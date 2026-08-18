import { useState } from 'react'
import { KeyRound, LockKeyhole } from 'lucide-react'
import { MODEL_OPTIONS, type ModelSettings, type ProviderId } from '../types/models'

interface ModelSetupProps {
  existing: ModelSettings | null
  onCancel?: () => void
  onSaved(settings: ModelSettings): void
}

export function ModelSetup({ existing, onCancel, onSaved }: ModelSetupProps) {
  const [provider, setProvider] = useState<ProviderId>(existing?.provider ?? 'openai')
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const selected = MODEL_OPTIONS.find((option) => option.provider === provider) ?? MODEL_OPTIONS[0]

  const save = async () => {
    if (!apiKey.trim()) {
      setError('Enter an API key for the selected provider.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const settings = await window.novelty.saveModelSettings({
        provider: selected.provider,
        modelId: selected.modelId,
        apiKey,
      })
      onSaved(settings)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message.replace(/^Error invoking remote method '[^']+':\s*/i, '')
          : 'Model settings could not be saved.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="setup-panel">
      <span className="setup-icon"><KeyRound size={20} /></span>
      <p className="setup-kicker">Private model access</p>
      <h2>{existing ? 'Update your model' : 'Connect a model'}</h2>
      <p className="setup-copy">Choose a provider and save its API key securely on this Mac.</p>

      <div className="model-options" role="radiogroup" aria-label="Model provider">
        {MODEL_OPTIONS.map((option) => (
          <button
            key={option.provider}
            className={option.provider === provider ? 'model-option model-option--selected' : 'model-option'}
            role="radio"
            aria-checked={option.provider === provider}
            onClick={() => setProvider(option.provider)}
          >
            <strong>{option.label}</strong><span>{option.providerLabel}</span>
          </button>
        ))}
      </div>

      <label className="key-field">
        <span>{selected.providerLabel} API key</span>
        <input
          type="password"
          autoComplete="off"
          placeholder={selected.keyPlaceholder}
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void save()
          }}
        />
      </label>
      <p className="secure-note"><LockKeyhole size={11} /> Encrypted with macOS secure storage</p>
      {error && <p className="chat-error" role="alert">{error}</p>}
      <div className="setup-actions">
        {onCancel && <button className="quiet-button" onClick={onCancel}>Cancel</button>}
        <button className="setup-save" disabled={saving || !apiKey.trim()} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save and continue'}
        </button>
      </div>
    </div>
  )
}
