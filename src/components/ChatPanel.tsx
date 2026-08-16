import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUp, MessageCircle, Sparkles } from 'lucide-react'
import type { ChatApi, ChatMessage, ChatRole } from '../types/chat'

function messageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
}

function normalizeMessage(text: string) {
  return text.trim()
}

export function ChatPanel() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const messageEndRef = useRef<HTMLDivElement>(null)

  const appendMessage = useCallback((role: ChatRole, text: string) => {
    const normalized = normalizeMessage(text)
    if (!normalized) return false
    setMessages((current) => [...current, { id: messageId(), role, text: normalized }])
    return true
  }, [])

  const appendUserMessage = useCallback((text: string) => appendMessage('user', text), [appendMessage])
  const appendAssistantMessage = useCallback((text: string) => appendMessage('assistant', text), [appendMessage])
  const submit = useCallback((text: string) => appendUserMessage(text), [appendUserMessage])

  useEffect(() => {
    const api: ChatApi = { appendUserMessage, appendAssistantMessage, submit }
    window.noveltyChat = api
    return () => {
      if (window.noveltyChat === api) delete window.noveltyChat
    }
  }, [appendAssistantMessage, appendUserMessage, submit])

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const submitDraft = () => {
    if (submit(draft)) setDraft('')
  }

  return (
    <aside className="chat-panel" aria-label="Conversation panel">
      <header className="chat-header">
        <div>
          <span className="chat-icon"><MessageCircle size={16} /></span>
          <div><strong>Conversation</strong><span>Ready when you are</span></div>
        </div>
        <span className="local-pill">Local</span>
      </header>

      <div className="message-list" aria-live="polite">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <Sparkles size={22} />
            <h2>A space for your thoughts</h2>
            <p>Write a message while you read. Assistant responses can be added through the chat API.</p>
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={`message-row message-row--${message.role}`}>
              <div className="message-label">{message.role === 'user' ? 'You' : 'Novelty'}</div>
              <div className="message-bubble">{message.text}</div>
            </div>
          ))
        )}
        <div ref={messageEndRef} />
      </div>

      <div className="composer-wrap">
        <div className="composer">
          <textarea
            aria-label="Message"
            placeholder="Write a message…"
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                submitDraft()
              }
            }}
          />
          <button aria-label="Send message" disabled={!draft.trim()} onClick={submitDraft}>
            <ArrowUp size={17} />
          </button>
        </div>
        <p>Enter to send · Shift + Enter for a new line</p>
      </div>
    </aside>
  )
}
