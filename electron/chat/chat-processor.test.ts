import type { LanguageModel } from 'ai'
import type { ContextManager } from '../context/context-manager'
import type { ModelSettingsStore } from '../persistence/model-settings-store'
import type { Context } from '../../src/types/context'
import { ChatProcessor, normalizeAiError, type ChatStreamFactory } from './chat-processor'

const context: Context = {
  id: 7,
  docId: '101',
  startPage: 1,
  endPage: 5,
  context: 'Stored PDF summary [Page 1].',
  isGlobal: false,
}

function dependencies(selectedContext: Context | null = context) {
  const settingsStore = {
    getWithSecret: vi.fn().mockResolvedValue({
      provider: 'openai', modelId: 'gpt-5-mini', hasApiKey: true, apiKey: 'test-key',
    }),
  } as unknown as ModelSettingsStore
  const contextManager = {
    getById: vi.fn().mockResolvedValue(selectedContext),
  } as unknown as ContextManager
  return { settingsStore, contextManager }
}

describe('ChatProcessor', () => {
  it('streams deltas with selected context and in-memory history', async () => {
    let capturedMessages: unknown
    const streamFactory: ChatStreamFactory = async function* (options) {
      capturedMessages = options.messages
      yield 'First '
      yield 'second'
    }
    const { settingsStore, contextManager } = dependencies()
    const processor = new ChatProcessor(settingsStore, contextManager, streamFactory)
    const deltas: string[] = []

    await processor.stream(
      {
        docId: '101', contextId: 7, message: 'Follow up',
        history: [{ role: 'user', text: 'Earlier' }, { role: 'assistant', text: 'Answer' }],
      },
      new AbortController().signal,
      (delta) => deltas.push(delta),
    )

    expect(deltas).toEqual(['First ', 'second'])
    expect(capturedMessages).toEqual(expect.arrayContaining([
      expect.objectContaining({ content: expect.stringContaining('Stored PDF summary') }),
      { role: 'user', content: 'Earlier' },
      { role: 'assistant', content: 'Answer' },
      { role: 'user', content: 'Follow up' },
    ]))
  })

  it('rejects missing contexts and malformed requests before streaming', async () => {
    const streamFactory = vi.fn() as unknown as ChatStreamFactory
    const missing = dependencies(null)
    const processor = new ChatProcessor(missing.settingsStore, missing.contextManager, streamFactory)
    await expect(
      processor.stream({ docId: '101', contextId: 7, message: 'Question', history: [] }, new AbortController().signal, vi.fn()),
    ).rejects.toThrow('selected context no longer exists')
    await expect(
      processor.stream({ docId: '101', contextId: 7, message: ' ', history: [] }, new AbortController().signal, vi.fn()),
    ).rejects.toThrow('message is required')
    expect(streamFactory).not.toHaveBeenCalled()
  })

  it('stops consuming chunks after cancellation', async () => {
    const controller = new AbortController()
    const streamFactory: ChatStreamFactory = async function* (_options: { model: LanguageModel }) {
      yield 'one'
      controller.abort()
      yield 'two'
    }
    const { settingsStore, contextManager } = dependencies()
    const deltas: string[] = []
    await new ChatProcessor(settingsStore, contextManager, streamFactory).stream(
      { docId: '101', contextId: 7, message: 'Question', history: [] },
      controller.signal,
      (delta) => deltas.push(delta),
    )
    expect(deltas).toEqual(['one'])
  })
})

describe('normalizeAiError', () => {
  it('maps authentication, quota, network, and unknown failures without leaking details', () => {
    expect(normalizeAiError(Object.assign(new Error('secret invalid'), { statusCode: 401 }))).toContain('API key')
    expect(normalizeAiError(Object.assign(new Error('quota'), { statusCode: 429 }))).toContain('quota')
    expect(normalizeAiError(new Error('fetch failed for https://provider.invalid?key=secret'))).toContain('connection')
    expect(normalizeAiError(new Error('raw provider internals'))).toBe('The model could not complete this request. Please try again.')
  })
})
