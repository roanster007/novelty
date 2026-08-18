import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { NoveltyBridge } from '../types/bridge'
import type { ChatEvent } from '../types/chat'
import type { Context } from '../types/context'
import { ChatPanel } from './ChatPanel'

const tempContext: Context = {
  id: 1,
  docId: '101',
  startPage: 1,
  endPage: 5,
  context: 'A context summary [Page 1].',
  isGlobal: false,
}

const globalContext: Context = {
  id: 2,
  docId: '101',
  startPage: 1,
  endPage: 10,
  context: 'Global context [Page 1].',
  isGlobal: true,
}

function documentMock() {
  return {
    numPages: 12,
    getPage: vi.fn(async (pageNumber: number) => ({
      getTextContent: vi.fn(async () => ({ items: [{ str: `Text from page ${pageNumber}`, hasEOL: true }] })),
    })),
  } as unknown as PDFDocumentProxy
}

function bridge(options?: { settings?: boolean; contexts?: Context[] }) {
  let listener: ((event: ChatEvent) => void) | null = null
  const contexts = options?.contexts ?? [tempContext]
  const novelty: NoveltyBridge = {
    openPdf: vi.fn(),
    getModelSettings: vi.fn().mockResolvedValue(
      options?.settings === false ? null : { provider: 'openai', modelId: 'gpt-5-mini', hasApiKey: true },
    ),
    saveModelSettings: vi.fn().mockResolvedValue({ provider: 'openai', modelId: 'gpt-5-mini', hasApiKey: true }),
    clearModelSettings: vi.fn(),
    listContexts: vi.fn().mockResolvedValue(contexts),
    createContext: vi.fn().mockResolvedValue(tempContext),
    mergeContext: vi.fn(),
    startChat: vi.fn().mockResolvedValue({ requestId: 'request-1' }),
    cancelChat: vi.fn(),
    onChatEvent: vi.fn((callback) => {
      listener = callback
      return () => {
        listener = null
      }
    }),
  }
  return { novelty, emit: (event: ChatEvent) => listener?.(event) }
}

function renderPanel(novelty: NoveltyBridge) {
  window.novelty = novelty
  return render(<ChatPanel document={documentMock()} docId="101" currentPage={1} />)
}

describe('ChatPanel', () => {
  afterEach(() => delete window.noveltyChat)

  it('gates the workspace behind encrypted model setup', async () => {
    const { novelty } = bridge({ settings: false, contexts: [] })
    const user = userEvent.setup()
    renderPanel(novelty)

    expect(await screen.findByText('Connect a model')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /claude haiku/i }))
    await user.type(screen.getByLabelText('Anthropic API key'), 'sk-ant-test')
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))

    expect(novelty.saveModelSettings).toHaveBeenCalledWith({
      provider: 'anthropic', modelId: 'claude-haiku-4-5', apiKey: 'sk-ant-test',
    })
    expect(await screen.findByText('Create PDF context')).toBeInTheDocument()
  })

  it('creates a page-bounded context before revealing chat', async () => {
    const { novelty } = bridge({ contexts: [] })
    const user = userEvent.setup()
    ;(novelty.listContexts as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([tempContext])
    renderPanel(novelty)

    expect(await screen.findByText('Create PDF context')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Context start page'))
    await user.type(screen.getByLabelText('Context start page'), '1')
    await user.clear(screen.getByLabelText('Context end page'))
    await user.type(screen.getByLabelText('Context end page'), '3')
    await user.click(screen.getByRole('button', { name: 'Generate context' }))

    await waitFor(() => expect(novelty.createContext).toHaveBeenCalled())
    expect(novelty.createContext).toHaveBeenCalledWith(expect.objectContaining({
      docId: '101', startPage: 1, endPage: 3, pageCount: 12, prompt: expect.stringContaining('[Page 1]'),
    }))
    expect(await screen.findByRole('textbox', { name: 'Message' })).toBeInTheDocument()
  })

  it('streams a response and sends prior completed messages on follow-up', async () => {
    const { novelty, emit } = bridge()
    const user = userEvent.setup()
    renderPanel(novelty)
    const composer = await screen.findByRole('textbox', { name: 'Message' })

    expect(window.noveltyChat?.submit('   ')).toBe(false)
    await user.type(composer, 'First question{enter}')
    await waitFor(() => expect(novelty.startChat).toHaveBeenCalledTimes(1))
    act(() => {
      emit({ requestId: 'request-1', type: 'delta', delta: 'Grounded ' })
      emit({ requestId: 'request-1', type: 'delta', delta: 'answer.' })
      emit({ requestId: 'request-1', type: 'complete', cancelled: false })
    })
    expect(await screen.findByText('Grounded answer.')).toBeInTheDocument()

    ;(novelty.startChat as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ requestId: 'request-2' })
    await user.type(composer, 'Follow up{enter}')
    await waitFor(() => expect(novelty.startChat).toHaveBeenCalledTimes(2))
    expect(novelty.startChat).toHaveBeenLastCalledWith(expect.objectContaining({
      message: 'Follow up',
      contextId: 1,
      history: [
        { role: 'user', text: 'First question' },
        { role: 'assistant', text: 'Grounded answer.' },
      ],
    }))
  })

  it('uses Shift+Enter for a newline and New chat clears the session', async () => {
    const { novelty } = bridge()
    const user = userEvent.setup()
    renderPanel(novelty)
    const composer = await screen.findByRole('textbox', { name: 'Message' })

    await user.type(composer, 'first{shift>}{enter}{/shift}second')
    expect(composer).toHaveValue('first\nsecond')
    act(() => expect(window.noveltyChat?.appendAssistantMessage('Session note')).toBe(true))
    expect(screen.getByText('Session note')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New chat' }))
    expect(screen.queryByText('Session note')).not.toBeInTheDocument()
    expect(composer).toHaveValue('')
  })

  it('merges a temporary context, selects global, and clears the chat', async () => {
    const { novelty } = bridge()
    const user = userEvent.setup()
    ;(novelty.mergeContext as ReturnType<typeof vi.fn>).mockResolvedValue(globalContext)
    ;(novelty.listContexts as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce([tempContext])
      .mockResolvedValueOnce([globalContext])
    renderPanel(novelty)
    await screen.findByRole('textbox', { name: 'Message' })
    act(() => window.noveltyChat?.appendUserMessage('Temporary session'))

    await user.click(screen.getByRole('button', { name: /merge pages 1-5 into global/i }))
    await waitFor(() => expect(novelty.mergeContext).toHaveBeenCalledWith({ docId: '101', tempContextId: 1 }))
    expect(screen.queryByText('Temporary session')).not.toBeInTheDocument()
    expect(await screen.findByRole('combobox', { name: 'Selected PDF context' })).toHaveValue('2')
  })

  it('cancels an active stream when Stop is pressed', async () => {
    const { novelty } = bridge()
    const user = userEvent.setup()
    renderPanel(novelty)
    const composer = await screen.findByRole('textbox', { name: 'Message' })
    await user.type(composer, 'Long answer{enter}')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop response' })).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Stop response' }))
    expect(novelty.cancelChat).toHaveBeenCalledWith('request-1')
  })

  it('does not persist messages when the panel remounts', async () => {
    const { novelty } = bridge()
    const first = renderPanel(novelty)
    await screen.findByRole('textbox', { name: 'Message' })
    act(() => window.noveltyChat?.appendAssistantMessage('Ephemeral message'))
    expect(screen.getByText('Ephemeral message')).toBeInTheDocument()
    first.unmount()

    renderPanel(novelty)
    await screen.findByRole('textbox', { name: 'Message' })
    expect(screen.queryByText('Ephemeral message')).not.toBeInTheDocument()
  })

  it('renders assistant messages on the left through the public API', async () => {
    const { novelty } = bridge()
    renderPanel(novelty)
    await screen.findByRole('textbox', { name: 'Message' })

    act(() => expect(window.noveltyChat?.appendAssistantMessage('An assistant response')).toBe(true))
    const message = screen.getByText('An assistant response')
    expect(message.closest('.message-row')).toHaveClass('message-row--assistant')
    expect(screen.getByText('Novelty')).toBeInTheDocument()
  })
})
