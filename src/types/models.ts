export const MODEL_OPTIONS = [
  {
    provider: 'openai',
    modelId: 'gpt-5-mini',
    label: 'GPT-5 mini',
    providerLabel: 'OpenAI',
    keyPlaceholder: 'sk-…',
  },
  {
    provider: 'anthropic',
    modelId: 'claude-haiku-4-5',
    label: 'Claude Haiku 4.5',
    providerLabel: 'Anthropic',
    keyPlaceholder: 'sk-ant-…',
  },
  {
    provider: 'google',
    modelId: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    providerLabel: 'Google',
    keyPlaceholder: 'AIza…',
  },
] as const

export type ProviderId = (typeof MODEL_OPTIONS)[number]['provider']
export type ModelId = (typeof MODEL_OPTIONS)[number]['modelId']

export interface ModelSettings {
  provider: ProviderId
  modelId: ModelId
  hasApiKey: true
}

export interface SaveModelSettingsInput {
  provider: ProviderId
  modelId: ModelId
  apiKey: string
}

export interface StoredModelSettings {
  provider: ProviderId
  modelId: ModelId
  encryptedApiKey: string
  updatedAt: string
}

export function isSupportedModel(provider: string, modelId: string) {
  return MODEL_OPTIONS.some((option) => option.provider === provider && option.modelId === modelId)
}
