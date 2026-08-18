import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowUp, BookOpenText, CircleStop, Layers3, MessageCircle, Plus, RotateCcw, Settings2, Sparkles } from 'lucide-react'
import { getPromptToGenerateContext, MAX_CONTEXT_PAGES } from '../services/prompt-manager'
import type { ChatApi, ChatEvent, ChatHistoryMessage, ChatMessage, ChatRole } from '../types/chat'
import type { Context } from '../types/context'
import type { ModelSettings } from '../types/models'
import { ModelSetup } from './ModelSetup'

interface ChatPanelProps {
  document: PDFDocumentProxy
  docId: string
  currentPage: number
}

function messageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
}

function normalizedError(error: unknown, fallback: string) {
  if (!(error instanceof Error)) return fallback
  return error.message.replace(/^Error invoking remote method '[^']+':\s*/i, '') || fallback
}

export function ChatPanel({ document, docId, currentPage }: ChatPanelProps) {
  const [settings, setSettings] = useState<ModelSettings | null>(null)
  const [contexts, setContexts] = useState<Context[]>([])
  const [selectedContextId, setSelectedContextId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [editingSettings, setEditingSettings] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [startPage, setStartPage] = useState(currentPage)
  const [endPage, setEndPage] = useState(Math.min(document.numPages, currentPage + 4))
  const [operation, setOperation] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const messageEndRef = useRef<HTMLDivElement>(null)
  const activeRequestRef = useRef<string | null>(null)
  const pendingEventsRef = useRef(new Map<string, ChatEvent[]>())
  const startInFlightRef = useRef(false)
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  const selectedContext = contexts.find((context) => context.id === selectedContextId) ?? null

  const resetChat = useCallback(() => {
    const requestId = activeRequestRef.current
    if (requestId) void window.novelty.cancelChat(requestId)
    activeRequestRef.current = null
    startInFlightRef.current = false
    pendingEventsRef.current.clear()
    setMessages([])
    setDraft('')
  }, [])

  const refreshContexts = useCallback(async () => {
    const values = await window.novelty.listContexts(docId)
    setContexts(values)
    return values
  }, [docId])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    void Promise.all([window.novelty.getModelSettings(), window.novelty.listContexts(docId)])
      .then(([savedSettings, savedContexts]) => {
        if (!active) return
        setSettings(savedSettings)
        setContexts(savedContexts)
        const preferred = savedContexts.find((context) => context.isGlobal) ?? savedContexts[0]
        setSelectedContextId(preferred?.id ?? null)
        setShowCreate(savedContexts.length === 0)
      })
      .catch((caught) => {
        if (active) setError(normalizedError(caught, 'Novelty could not load your local settings.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      resetChat()
    }
  }, [docId, resetChat])

  const applyChatEvent = useCallback((event: ChatEvent) => {
    setMessages((current) =>
      current.map((message) => {
        if (message.requestId !== event.requestId) return message
        if (event.type === 'delta') return { ...message, text: message.text + event.delta }
        if (event.type === 'error') return { ...message, text: event.message, status: 'error' }
        return {
          ...message,
          text: message.text || (event.cancelled ? 'Response stopped.' : 'No response was returned.'),
          status: 'complete',
        }
      }),
    )
    if (event.type !== 'delta' && activeRequestRef.current === event.requestId) activeRequestRef.current = null
  }, [])

  useEffect(() => {
    return window.novelty.onChatEvent((event) => {
      if (activeRequestRef.current === event.requestId) applyChatEvent(event)
      else if (startInFlightRef.current) {
        const pending = pendingEventsRef.current.get(event.requestId) ?? []
        pending.push(event)
        pendingEventsRef.current.set(event.requestId, pending)
      }
    })
  }, [applyChatEvent])

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const appendMessage = useCallback((role: ChatRole, text: string) => {
    const normalized = text.trim()
    if (!normalized) return false
    setMessages((current) => [...current, { id: messageId(), role, text: normalized, status: 'complete' }])
    return true
  }, [])

  const sendMessage = useCallback(async (text: string) => {
    const normalized = text.trim()
    const contextId = selectedContextId
    if (!normalized || !contextId || activeRequestRef.current) return false
    const history: ChatHistoryMessage[] = messagesRef.current
      .filter((message) => message.status === 'complete' && message.text)
      .map(({ role, text: historyText }) => ({ role, text: historyText }))
    const userMessage: ChatMessage = { id: messageId(), role: 'user', text: normalized, status: 'complete' }
    const assistantId = messageId()
    const assistantMessage: ChatMessage = { id: assistantId, role: 'assistant', text: '', status: 'streaming' }
    setMessages((current) => [...current, userMessage, assistantMessage])
    setDraft('')
    setError(null)
    startInFlightRef.current = true
    try {
      const { requestId } = await window.novelty.startChat({ docId, contextId, message: normalized, history })
      activeRequestRef.current = requestId
      startInFlightRef.current = false
      setMessages((current) => current.map((message) => (message.id === assistantId ? { ...message, requestId } : message)))
      const pending = pendingEventsRef.current.get(requestId) ?? []
      pendingEventsRef.current.delete(requestId)
      pending.forEach(applyChatEvent)
    } catch (caught) {
      startInFlightRef.current = false
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? { ...message, text: normalizedError(caught, 'The request could not be started.'), status: 'error' }
            : message,
        ),
      )
    }
    return true
  }, [applyChatEvent, docId, selectedContextId])

  useEffect(() => {
    const api: ChatApi = {
      appendUserMessage: (text) => appendMessage('user', text),
      appendAssistantMessage: (text) => appendMessage('assistant', text),
      submit: (text) => {
        if (!text.trim() || !selectedContextId || activeRequestRef.current) return false
        void sendMessage(text)
        return true
      },
    }
    window.noveltyChat = api
    return () => {
      if (window.noveltyChat === api) delete window.noveltyChat
    }
  }, [appendMessage, selectedContextId, sendMessage])

  const createContext = async () => {
    setOperation('Creating context…')
    setError(null)
    try {
      const prompt = await getPromptToGenerateContext(document, startPage, endPage)
      const created = await window.novelty.createContext({
        docId,
        startPage,
        endPage,
        pageCount: document.numPages,
        prompt,
      })
      await refreshContexts()
      resetChat()
      setSelectedContextId(created.id)
      setShowCreate(false)
    } catch (caught) {
      setError(normalizedError(caught, 'Context creation failed.'))
    } finally {
      setOperation(null)
    }
  }

  const mergeSelected = async () => {
    if (!selectedContext || selectedContext.isGlobal) return
    setOperation('Merging into global…')
    setError(null)
    try {
      resetChat()
      const global = await window.novelty.mergeContext({ docId, tempContextId: selectedContext.id })
      await refreshContexts()
      setSelectedContextId(global.id)
    } catch (caught) {
      setError(normalizedError(caught, 'Context merge failed.'))
    } finally {
      setOperation(null)
    }
  }

  const chooseContext = (value: string) => {
    resetChat()
    setSelectedContextId(Number(value))
  }

  const openCreate = () => {
    setStartPage(currentPage)
    setEndPage(Math.min(document.numPages, currentPage + 4))
    setShowCreate(true)
    setError(null)
  }

  if (loading) {
    return <aside className="chat-panel chat-panel--centered"><span className="loader" /><p>Loading your workspace…</p></aside>
  }

  return (
    <aside className="chat-panel" aria-label="Conversation panel">
      <header className="chat-header">
        <div><span className="chat-icon"><MessageCircle size={16} /></span><div><strong>Conversation</strong><span>{settings ? 'PDF-grounded agent' : 'Setup required'}</span></div></div>
        {settings && <button className="header-icon-button" aria-label="Model settings" onClick={() => setEditingSettings(true)}><Settings2 size={15} /></button>}
      </header>

      {!settings || editingSettings ? (
        <div className="panel-scroll">
          {error && <p className="chat-error chat-error--bar" role="alert">{error}</p>}
          <ModelSetup
            existing={settings}
            onCancel={settings ? () => setEditingSettings(false) : undefined}
            onSaved={(saved) => {
              resetChat()
              setSettings(saved)
              setEditingSettings(false)
            }}
          />
        </div>
      ) : (
        <>
          <div className="context-toolbar">
            <label>
              <Layers3 size={13} />
              <select
                aria-label="Selected PDF context"
                value={selectedContextId ?? ''}
                disabled={contexts.length === 0 || Boolean(operation)}
                onChange={(event) => chooseContext(event.target.value)}
              >
                {contexts.length === 0 && <option value="">No context yet</option>}
                {contexts.map((context) => (
                  <option key={context.id} value={context.id}>
                    {context.isGlobal ? `Global · pages ${context.startPage}-${context.endPage}` : `Pages ${context.startPage}-${context.endPage}`}
                  </option>
                ))}
              </select>
            </label>
            <button aria-label="Create context" title="Create context" onClick={openCreate}><Plus size={15} /></button>
            <button aria-label="New chat" title="New chat" disabled={!selectedContext} onClick={resetChat}><RotateCcw size={14} /></button>
          </div>

          {selectedContext && !selectedContext.isGlobal && !showCreate && (
            <button className="merge-banner" disabled={Boolean(operation)} onClick={() => void mergeSelected()}>
              <BookOpenText size={13} /> Merge pages {selectedContext.startPage}-{selectedContext.endPage} into global
            </button>
          )}

          {(showCreate || contexts.length === 0) && (
            <div className="context-creator">
              <div><Sparkles size={15} /><span><strong>Create PDF context</strong><small>Up to {MAX_CONTEXT_PAGES} pages</small></span></div>
              <div className="range-fields">
                <label>From<input aria-label="Context start page" type="number" min={1} max={document.numPages} value={startPage} onChange={(event) => setStartPage(Number(event.target.value))} /></label>
                <span>—</span>
                <label>To<input aria-label="Context end page" type="number" min={1} max={document.numPages} value={endPage} onChange={(event) => setEndPage(Number(event.target.value))} /></label>
              </div>
              <div className="creator-actions">
                {contexts.length > 0 && <button className="quiet-button" onClick={() => setShowCreate(false)}>Cancel</button>}
                <button className="create-button" disabled={Boolean(operation)} onClick={() => void createContext()}>{operation ?? 'Generate context'}</button>
              </div>
            </div>
          )}

          {error && <p className="chat-error chat-error--bar" role="alert">{error}</p>}

          {selectedContext && !showCreate ? (
            <>
              <div className="message-list" aria-live="polite">
                {messages.length === 0 ? (
                  <div className="chat-empty"><Sparkles size={22} /><h2>Ask this document</h2><p>Questions use {selectedContext.isGlobal ? 'your global PDF context' : `pages ${selectedContext.startPage}-${selectedContext.endPage}`} and stay in this session.</p></div>
                ) : messages.map((message) => (
                  <div key={message.id} className={`message-row message-row--${message.role}`}>
                    <div className="message-label">{message.role === 'user' ? 'You' : 'Novelty'}</div>
                    <div className={`message-bubble${message.status === 'error' ? ' message-bubble--error' : ''}`}>
                      {message.text || <span className="typing-dots"><i /><i /><i /></span>}
                    </div>
                  </div>
                ))}
                <div ref={messageEndRef} />
              </div>
              <div className="composer-wrap">
                <div className="composer">
                  <textarea aria-label="Message" placeholder="Ask about this PDF…" rows={1} maxLength={8000} value={draft} disabled={Boolean(activeRequestRef.current)} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendMessage(draft) } }} />
                  {activeRequestRef.current ? (
                    <button className="stop-button" aria-label="Stop response" onClick={() => void window.novelty.cancelChat(activeRequestRef.current!)}><CircleStop size={17} /></button>
                  ) : (
                    <button aria-label="Send message" disabled={!draft.trim()} onClick={() => void sendMessage(draft)}><ArrowUp size={17} /></button>
                  )}
                </div>
                <p>Enter to send · Shift + Enter for a new line</p>
              </div>
            </>
          ) : !showCreate && (
            <div className="context-gate"><BookOpenText size={24} /><h2>Create a context to begin</h2><p>Novelty summarizes a focused page range before answering questions.</p><button onClick={openCreate}>Create context</button></div>
          )}
        </>
      )}
    </aside>
  )
}
