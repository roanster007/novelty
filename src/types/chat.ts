export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
  status?: 'complete' | 'streaming' | 'error'
  requestId?: string
}

export interface ChatApi {
  appendUserMessage(text: string): boolean
  appendAssistantMessage(text: string): boolean
  submit(text: string): boolean
}

export interface ChatHistoryMessage {
  role: ChatRole
  text: string
}

export interface StartChatInput {
  docId: string
  contextId: number
  message: string
  history: ChatHistoryMessage[]
}

export type ChatEvent =
  | { requestId: string; type: 'delta'; delta: string }
  | { requestId: string; type: 'complete'; cancelled: boolean }
  | { requestId: string; type: 'error'; message: string }
