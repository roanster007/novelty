import { randomUUID } from 'node:crypto'
import type { ChatEvent, StartChatInput } from '../../src/types/chat'
import { normalizeAiError, type ChatProcessor } from './chat-processor'

interface ActiveRequest {
  ownerId: number
  controller: AbortController
}

export class ChatRequestRegistry {
  private readonly active = new Map<string, ActiveRequest>()

  constructor(private readonly processor: ChatProcessor) {}

  start(ownerId: number, input: StartChatInput, emit: (event: ChatEvent) => void) {
    const requestId = randomUUID()
    const controller = new AbortController()
    this.active.set(requestId, { ownerId, controller })
    setTimeout(() => {
      void this.processor
        .stream(input, controller.signal, (delta) => emit({ requestId, type: 'delta', delta }))
        .then(() => emit({ requestId, type: 'complete', cancelled: controller.signal.aborted }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) emit({ requestId, type: 'complete', cancelled: true })
          else emit({ requestId, type: 'error', message: normalizeAiError(error) })
        })
        .finally(() => this.active.delete(requestId))
    }, 0)
    return requestId
  }

  cancel(ownerId: number, requestId: string) {
    const request = this.active.get(requestId)
    if (request?.ownerId === ownerId) request.controller.abort()
  }

  cancelOwner(ownerId: number) {
    for (const request of this.active.values()) {
      if (request.ownerId === ownerId) request.controller.abort()
    }
  }

  cancelAll() {
    for (const request of this.active.values()) request.controller.abort()
  }
}
