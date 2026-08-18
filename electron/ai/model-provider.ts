import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'
import type { ModelSettingsWithSecret } from '../persistence/model-settings-store'

export function createLanguageModel(settings: ModelSettingsWithSecret): LanguageModel {
  switch (settings.provider) {
    case 'openai':
      return createOpenAI({ apiKey: settings.apiKey })('gpt-5-mini')
    case 'anthropic':
      return createAnthropic({ apiKey: settings.apiKey })('claude-haiku-4-5')
    case 'google':
      return createGoogleGenerativeAI({ apiKey: settings.apiKey })('gemini-2.5-flash')
  }
}
