import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'
import type { NoveltyBridge } from './types/bridge'

const getDocument = vi.fn()

vi.mock('pdfjs-dist', () => ({
  getDocument: (...args: unknown[]) => getDocument(...args),
  GlobalWorkerOptions: { workerSrc: '' },
  TextLayer: class {},
}))

vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: 'worker.js' }))

function loadingTask(result: object | Error) {
  const destroy = vi.fn().mockResolvedValue(undefined)
  return {
    destroy,
    promise: result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
  }
}

function bridge(openPdf: NoveltyBridge['openPdf']): NoveltyBridge {
  return {
    openPdf,
    getModelSettings: vi.fn().mockResolvedValue(null),
    saveModelSettings: vi.fn(),
    clearModelSettings: vi.fn(),
    listContexts: vi.fn().mockResolvedValue([]),
    createContext: vi.fn(),
    mergeContext: vi.fn(),
    startChat: vi.fn(),
    cancelChat: vi.fn(),
    onChatEvent: vi.fn(() => () => undefined),
  }
}

describe('App PDF lifecycle', () => {
  beforeEach(() => {
    getDocument.mockReset()
  })

  it('stays on the dashboard when native selection is cancelled', async () => {
    window.novelty = bridge(vi.fn().mockResolvedValue({ status: 'cancelled' }))
    render(<App />)

    await userEvent.click(screen.getByRole('button', { name: /open pdf/i }))
    expect(getDocument).not.toHaveBeenCalled()
    expect(screen.getByText('Begin with a document')).toBeInTheDocument()
  })

  it('shows a normalized invalid PDF error', async () => {
    const error = new Error('parser details')
    error.name = 'InvalidPDFException'
    getDocument.mockImplementationOnce(() => loadingTask(error))
    window.novelty = bridge(
      vi.fn().mockResolvedValue({
        status: 'selected', file: { name: 'broken.pdf', docId: 'broken', data: new Uint8Array([1]) },
      }),
    )
    render(<App />)

    await userEvent.click(screen.getByRole('button', { name: /open pdf/i }))
    expect(await screen.findByText('That document wouldn’t open.')).toBeInTheDocument()
    expect(screen.getByText(/not a valid PDF/)).toBeInTheDocument()
  })

  it('destroys the previous loading task when replacing a document', async () => {
    const firstTask = loadingTask({ numPages: 0, fingerprints: ['one'] })
    const secondTask = loadingTask({ numPages: 0, fingerprints: ['two'] })
    getDocument.mockReturnValueOnce(firstTask).mockReturnValueOnce(secondTask)
    const openPdf = vi
      .fn()
      .mockResolvedValueOnce({ status: 'selected', file: { name: 'one.pdf', docId: 'one', data: new Uint8Array([1]) } })
      .mockResolvedValueOnce({ status: 'selected', file: { name: 'two.pdf', docId: 'two', data: new Uint8Array([2]) } })
    window.novelty = bridge(openPdf)
    render(<App />)

    await userEvent.click(screen.getByRole('button', { name: /open pdf/i }))
    expect(await screen.findByText('one.pdf')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /open another/i }))

    await waitFor(() => expect(firstTask.destroy).toHaveBeenCalledOnce())
    expect(await screen.findByText('two.pdf')).toBeInTheDocument()
  })
})
