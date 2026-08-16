import { render, waitFor } from '@testing-library/react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { PdfPage } from './PdfPage'

const textLayerMocks = vi.hoisted(() => ({
  render: vi.fn(() => Promise.resolve()),
  cancel: vi.fn(),
}))

vi.mock('pdfjs-dist', () => ({
  TextLayer: class {
    render = textLayerMocks.render
    cancel = textLayerMocks.cancel
  },
}))

function pageWithRender(promise: Promise<void>, cancel = vi.fn()) {
  const render = vi.fn(() => ({ promise, cancel }))
  return {
    render,
    cancel,
    page: {
      getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
      render,
      streamTextContent: vi.fn(() => new ReadableStream()),
    },
  }
}

describe('PdfPage', () => {
  beforeEach(() => {
    textLayerMocks.render.mockClear()
    textLayerMocks.cancel.mockClear()
  })

  it('cancels canvas and text rendering when zoom changes', async () => {
    const first = pageWithRender(new Promise(() => undefined))
    const second = pageWithRender(Promise.resolve())
    const getPage = vi.fn().mockResolvedValueOnce(first.page).mockResolvedValueOnce(second.page)
    const document = { getPage } as unknown as PDFDocumentProxy
    const { rerender } = render(
      <PdfPage document={document} pageNumber={1} scale={1} shouldRender onError={vi.fn()} />,
    )

    await waitFor(() => expect(first.render).toHaveBeenCalledOnce())
    rerender(<PdfPage document={document} pageNumber={1} scale={1.25} shouldRender onError={vi.fn()} />)

    expect(first.cancel).toHaveBeenCalledOnce()
    expect(textLayerMocks.cancel).toHaveBeenCalledOnce()
    await waitFor(() => expect(second.render).toHaveBeenCalledOnce())
  })

  it('reports page rendering failures', async () => {
    const failure = pageWithRender(Promise.reject(new Error('canvas failed')))
    const onError = vi.fn()
    const document = { getPage: vi.fn().mockResolvedValue(failure.page) } as unknown as PDFDocumentProxy
    render(<PdfPage document={document} pageNumber={4} scale={1} shouldRender onError={onError} />)

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Page 4 could not be rendered.'))
  })

  it('does not allocate a canvas for pages outside the render window', () => {
    const getPage = vi.fn()
    const document = { getPage } as unknown as PDFDocumentProxy
    const { container } = render(
      <PdfPage document={document} pageNumber={20} scale={1} shouldRender={false} onError={vi.fn()} />,
    )

    expect(getPage).not.toHaveBeenCalled()
    expect(container.querySelector('canvas')).toHaveAttribute('width', '0')
    expect(container.querySelector('.page-placeholder')).toBeInTheDocument()
  })
})
