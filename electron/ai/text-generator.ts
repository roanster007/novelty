import { generateText } from 'ai'
import type { ModelSettingsStore } from '../persistence/model-settings-store'
import { createLanguageModel } from './model-provider'
import { normalizeAiError } from './errors'

export interface TextGenerator {
  generate(prompt: string, maxOutputTokens?: number): Promise<string>
}

export class AiTextGenerator implements TextGenerator {
  constructor(private readonly settingsStore: ModelSettingsStore) {}

  async generate(prompt: string, maxOutputTokens = 1400) {
    const settings = await this.settingsStore.getWithSecret()
    if (!settings) throw new Error('Configure a model and API key first.')
    let result
    try {
      result = await generateText({
        model: createLanguageModel(settings),
        prompt,
        maxOutputTokens,
        maxRetries: 2,
        timeout: { totalMs: 90_000 },
      })
    } catch (error) {
      throw new Error(normalizeAiError(error))
    }
    const text = result.text.trim()
    if (!text) throw new Error('The model returned an empty response.')
    return text
  }
}
