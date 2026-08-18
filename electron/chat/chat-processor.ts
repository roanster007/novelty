import { streamText, type LanguageModel, type ModelMessage } from 'ai'
import type { ContextManager } from '../context/context-manager'
import type { ModelSettingsStore } from '../persistence/model-settings-store'
import { createLanguageModel } from '../ai/model-provider'
import { getResponsePrompt } from '../../src/services/prompt-manager'
import type { StartChatInput } from '../../src/types/chat'
import { normalizeAiError } from '../ai/errors'

export { normalizeAiError } from '../ai/errors'

export interface ChatStreamOptions {
  model: LanguageModel
  instructions: string
  messages: ModelMessage[]
  abortSignal: AbortSignal
}

export type ChatStreamFactory = (options: ChatStreamOptions) => AsyncIterable<string>

async function* defaultStreamFactory(options: ChatStreamOptions) {
  const result = streamText({
    ...options,
    maxOutputTokens: 1400,
    maxRetries: 2,
    timeout: { totalMs: 120_000, chunkMs: 30_000 },
  })
  yield* result.textStream
}

function validateChatInput(input: StartChatInput) {
  if (!input.docId || !Number.isInteger(input.contextId)) throw new Error('Choose a PDF context first.')
  if (!input.message.trim()) throw new Error('A message is required.')
  if (input.message.length > 8_000) throw new Error('The message is too long.')
  if (!Array.isArray(input.history) || input.history.length > 40) throw new Error('The chat history is too long.')
  if (input.history.some((entry) => !['user', 'assistant'].includes(entry.role) || typeof entry.text !== 'string')) {
    throw new Error('The chat history is invalid.')
  }
  if (input.history.reduce((length, entry) => length + entry.text.length, 0) > 100_000) {
    throw new Error('The chat history is too long.')
  }
}

export class ChatProcessor {
  constructor(
    private readonly settingsStore: ModelSettingsStore,
    private readonly contextManager: ContextManager,
    private readonly streamFactory: ChatStreamFactory = defaultStreamFactory,
  ) {}

  async stream(input: StartChatInput, signal: AbortSignal, onDelta: (delta: string) => void) {
    validateChatInput(input)
    const [settings, context] = await Promise.all([
      this.settingsStore.getWithSecret(),
      this.contextManager.getById(input.docId, input.contextId),
    ])
    if (!settings) throw new Error('Configure a model and API key first.')
    if (!context) throw new Error('The selected context no longer exists.')
    const prompt = getResponsePrompt(input.message.trim(), context, input.history)
    let output = ''
    for await (const delta of this.streamFactory({
      model: createLanguageModel(settings),
      instructions: prompt.instructions,
      messages: prompt.messages,
      abortSignal: signal,
    })) {
      if (signal.aborted) break
      output += delta
      onDelta(delta)
    }
    if (!signal.aborted && !output.trim()) throw new Error('The model returned an empty response.')
  }
}
