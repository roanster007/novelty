import type { ChatEvent, StartChatInput } from '../../src/types/chat'
import type { ChatProcessor } from './chat-processor'
import { ChatRequestRegistry } from './chat-request-registry'

const input: StartChatInput = { docId: '101', contextId: 1, message: 'Question', history: [] }

describe('ChatRequestRegistry', () => {
  it('emits request-scoped deltas and completion', async () => {
    const processor = {
      stream: vi.fn(async (_input, _signal, onDelta) => onDelta('chunk')),
    } as unknown as ChatProcessor
    const registry = new ChatRequestRegistry(processor)
    const events: ChatEvent[] = []
    const requestId = registry.start(10, input, (event) => events.push(event))

    await vi.waitFor(() => expect(events).toHaveLength(2))
    expect(events).toEqual([
      { requestId, type: 'delta', delta: 'chunk' },
      { requestId, type: 'complete', cancelled: false },
    ])
  })

  it('allows only the owning renderer to cancel a request', async () => {
    let capturedSignal: AbortSignal | undefined
    const processor = {
      stream: vi.fn(async (_input, signal) => {
        capturedSignal = signal
        await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }))
      }),
    } as unknown as ChatProcessor
    const registry = new ChatRequestRegistry(processor)
    const events: ChatEvent[] = []
    const requestId = registry.start(10, input, (event) => events.push(event))
    await vi.waitFor(() => expect(capturedSignal).toBeDefined())

    registry.cancel(11, requestId)
    expect(capturedSignal?.aborted).toBe(false)
    registry.cancel(10, requestId)
    expect(capturedSignal?.aborted).toBe(true)
    await vi.waitFor(() => expect(events).toContainEqual({ requestId, type: 'complete', cancelled: true }))
  })
})
