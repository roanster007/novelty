import { useEffect, useRef, useState } from 'react'
import { TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'

interface PdfPageProps {
  document: PDFDocumentProxy
  pageNumber: number
  scale: number
  onError(message: string): void
}

export function PdfPage({ document, pageNumber, scale, onError }: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 612, height: 792 })

  useEffect(() => {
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
        setSize({ width: viewport.width, height: viewport.height })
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
    }
  }, [document, onError, pageNumber, scale])

  return (
    <article
      className="pdf-page"
      data-page-number={pageNumber}
      aria-label={`Page ${pageNumber}`}
      style={{ width: size.width, height: size.height }}
    >
      <canvas ref={canvasRef} />
      <div ref={textLayerRef} className="text-layer" />
      <span className="page-number">{pageNumber}</span>
    </article>
  )
}
