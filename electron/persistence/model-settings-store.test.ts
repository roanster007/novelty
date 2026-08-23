import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { NoveltyDatabase } from './database'
import { ModelSettingsStore, type SecretCipher } from './model-settings-store'

function testCipher(available = true): SecretCipher {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (value) => Buffer.from(`encrypted:${value}`, 'utf8'),
    decryptString: (value) => value.toString('utf8').replace(/^encrypted:/, ''),
  }
}

describe('ModelSettingsStore', () => {
  let location: string
  let database: NoveltyDatabase

  beforeEach(async () => {
    location = await mkdtemp(path.join(tmpdir(), 'novelty-settings-'))
    database = new NoveltyDatabase(location)
  })

  afterEach(async () => {
    await database.close()
    await rm(location, { recursive: true, force: true })
  })

  it('stores only ciphertext and returns a public settings view', async () => {
    const store = new ModelSettingsStore(database, testCipher())
    const settings = await store.save({ provider: 'openai', modelId: 'gpt-5-mini', apiKey: 'secret-key' })

    expect(settings).toEqual({ provider: 'openai', modelId: 'gpt-5-mini', hasApiKey: true })
    expect(await store.get()).toEqual(settings)
    expect(await store.getWithSecret()).toEqual({ ...settings, apiKey: 'secret-key' })

    const stored = await database.get<Record<string, unknown>>('settings:model')
    expect(stored?.encryptedApiKey).not.toContain('secret-key')
    expect(stored).not.toHaveProperty('apiKey')
  })

  it('rejects unsupported provider/model pairs and blank keys', async () => {
    const store = new ModelSettingsStore(database, testCipher())
    await expect(
      store.save({ provider: 'openai', modelId: 'gemini-3.6-flash', apiKey: 'key' }),
    ).rejects.toThrow('Unsupported model')
    await expect(store.save({ provider: 'openai', modelId: 'gpt-5-mini', apiKey: '  ' })).rejects.toThrow(
      'API key is required',
    )
  })

  it('never falls back to plaintext when secure storage is unavailable', async () => {
    const store = new ModelSettingsStore(database, testCipher(false))
    await expect(store.save({ provider: 'google', modelId: 'gemini-3.6-flash', apiKey: 'key' })).rejects.toThrow(
      'Secure credential storage is unavailable',
    )
    expect(await store.get()).toBeNull()
  })

  it('clears saved settings', async () => {
    const store = new ModelSettingsStore(database, testCipher())
    await store.save({ provider: 'anthropic', modelId: 'claude-haiku-4-5', apiKey: 'key' })
    await store.clear()
    expect(await store.get()).toBeNull()
  })
})
