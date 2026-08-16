export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
}

export interface ChatApi {
  appendUserMessage(text: string): boolean
  appendAssistantMessage(text: string): boolean
  submit(text: string): boolean
}
