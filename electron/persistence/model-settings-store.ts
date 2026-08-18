import type { KeyValueDatabase } from './database'
import {
  isSupportedModel,
  type ModelSettings,
  type SaveModelSettingsInput,
  type StoredModelSettings,
} from '../../src/types/models'

const SETTINGS_KEY = 'settings:model'

export interface SecretCipher {
  isEncryptionAvailable(): boolean
  encryptString(value: string): Buffer
  decryptString(value: Buffer): string
}

export interface ModelSettingsWithSecret extends ModelSettings {
  apiKey: string
}

function validateInput(input: SaveModelSettingsInput) {
  if (!isSupportedModel(input.provider, input.modelId)) throw new Error('Unsupported model selection.')
  if (!input.apiKey.trim()) throw new Error('An API key is required.')
}

export class ModelSettingsStore {
  constructor(
    private readonly database: KeyValueDatabase,
    private readonly cipher: SecretCipher,
  ) {}

  async get(): Promise<ModelSettings | null> {
    const stored = await this.database.get<StoredModelSettings & Record<string, unknown>>(SETTINGS_KEY)
    if (!stored) return null
    if (!isSupportedModel(stored.provider, stored.modelId) || !stored.encryptedApiKey) return null
    return { provider: stored.provider, modelId: stored.modelId, hasApiKey: true }
  }

  async getWithSecret(): Promise<ModelSettingsWithSecret | null> {
    const stored = await this.database.get<StoredModelSettings & Record<string, unknown>>(SETTINGS_KEY)
    if (!stored) return null
    if (!isSupportedModel(stored.provider, stored.modelId) || !stored.encryptedApiKey) return null
    try {
      const apiKey = this.cipher.decryptString(Buffer.from(stored.encryptedApiKey, 'base64'))
      return { provider: stored.provider, modelId: stored.modelId, hasApiKey: true, apiKey }
    } catch {
      throw new Error('The saved API key could not be decrypted. Please configure it again.')
    }
  }

  async save(input: SaveModelSettingsInput): Promise<ModelSettings> {
    validateInput(input)
    if (!this.cipher.isEncryptionAvailable()) {
      throw new Error('Secure credential storage is unavailable on this Mac.')
    }
    const encryptedApiKey = this.cipher.encryptString(input.apiKey.trim()).toString('base64')
    const stored: StoredModelSettings & Record<string, unknown> = {
      provider: input.provider,
      modelId: input.modelId,
      encryptedApiKey,
      updatedAt: new Date().toISOString(),
    }
    await this.database.put(SETTINGS_KEY, stored)
    return { provider: input.provider, modelId: input.modelId, hasApiKey: true }
  }

  async clear() {
    await this.database.del(SETTINGS_KEY)
  }
}
