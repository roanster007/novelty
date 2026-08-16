import { useEffect, useRef, useState } from 'react'
import { TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'

interface PdfPageProps {
  document: PDFDocumentProxy
  pageNumber: number
  scale: number
  shouldRender: boolean
  onError(message: string): void
}

const DEFAULT_PAGE_SIZE = { width: 595, height: 842 }

export function PdfPage({ document, pageNumber, scale, shouldRender, onError }: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const [baseSize, setBaseSize] = useState(DEFAULT_PAGE_SIZE)

  useEffect(() => {
    if (!shouldRender) return

    let active = true
    let renderTask: RenderTask | null = null
    let textLayer: TextLayer | null = null

    void document
      .getPage(pageNumber)
      .then(async (page) => {
        if (!active || !canvasRef.current || !textLayerRef.current) return
        const viewport = page.getViewport({ scale })
        const outputScale = Math.min(window.devicePixelRatio || 1, 2)
        const canvas = canvasRef.current
        setBaseSize({ width: viewport.width / scale, height: viewport.height / scale })
        canvas.width = Math.floor(viewport.width * outputScale)
        canvas.height = Math.floor(viewport.height * outputScale)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`

        textLayerRef.current.replaceChildren()
        renderTask = page.render({
          canvas,
          viewport,
          transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
        })
        textLayer = new TextLayer({
          textContentSource: page.streamTextContent({ includeMarkedContent: true }),
          container: textLayerRef.current,
          viewport,
        })
        await Promise.all([renderTask.promise, textLayer.render()])
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof Error && error.name === 'RenderingCancelledException')) return
        onError(`Page ${pageNumber} could not be rendered.`)
      })

    return () => {
      active = false
      renderTask?.cancel()
      textLayer?.cancel()
      if (canvasRef.current) {
        canvasRef.current.width = 0
        canvasRef.current.height = 0
      }
      textLayerRef.current?.replaceChildren()
    }
  }, [document, onError, pageNumber, scale, shouldRender])

  return (
    <article
      className="pdf-page"
      data-page-number={pageNumber}
      aria-label={`Page ${pageNumber}`}
      style={{ width: baseSize.width * scale, height: baseSize.height * scale }}
    >
      <canvas ref={canvasRef} width={shouldRender ? undefined : 0} height={shouldRender ? undefined : 0} />
      <div ref={textLayerRef} className="text-layer" />
      {!shouldRender && <span className="page-placeholder" aria-hidden="true" />}
      <span className="page-number">{pageNumber}</span>
    </article>
  )
}
