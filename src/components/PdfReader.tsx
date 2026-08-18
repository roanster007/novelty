import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, FolderOpen } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChatPanel } from './ChatPanel'
import { PdfPage } from './PdfPage'
import { ZoomControls, clampZoom } from './ZoomControls'

interface PdfReaderProps {
  document: PDFDocumentProxy
  docId: string
  fileName: string
  pickerError: string | null
  onOpen(): void
}

export function findMostVisiblePage(entries: IntersectionObserverEntry[], fallback: number) {
  const visible = entries.filter((entry) => entry.isIntersecting)
  if (visible.length === 0) return fallback
  visible.sort((a, b) => b.intersectionRatio - a.intersectionRatio)
  return Number((visible[0].target as HTMLElement).dataset.pageNumber) || fallback
}

export function shouldRenderPage(pageNumber: number, currentPage: number, buffer = 2) {
  return Math.abs(pageNumber - currentPage) <= buffer
}

export function PdfReader({ document, docId, fileName, pickerError, onOpen }: PdfReaderProps) {
  const [zoom, setZoom] = useState(1)
  const [currentPage, setCurrentPage] = useState(1)
  const [renderError, setRenderError] = useState<string | null>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const pages = useMemo(() => Array.from({ length: document.numPages }, (_, index) => index + 1), [document])

  useEffect(() => {
    setCurrentPage(1)
    setZoom(1)
    setRenderError(null)
  }, [document])

  useEffect(() => {
    const root = scrollerRef.current
    if (!root) return
    const observer = new IntersectionObserver(
      (entries) => setCurrentPage((page) => findMostVisiblePage(entries, page)),
      { root, threshold: [0.1, 0.25, 0.5, 0.75, 0.95] },
    )
    root.querySelectorAll<HTMLElement>('[data-page-number]').forEach((page) => observer.observe(page))
    return () => observer.disconnect()
  }, [document, zoom])

  return (
    <main className="reader-shell">
      <section className="reader-pane">
        <header className="reader-toolbar">
          <div className="document-title" title={fileName}>
            <FileText size={16} /> <span>{fileName}</span>
          </div>
          <div className="page-indicator" aria-label={`Page ${currentPage} of ${document.numPages}`}>
            <strong>{currentPage}</strong><span>/</span><span>{document.numPages}</span>
          </div>
          <button className="toolbar-action" onClick={onOpen}>
            <FolderOpen size={16} /> Open another
          </button>
        </header>

        {(pickerError || renderError) && (
          <div className="reader-error" role="alert">{pickerError ?? renderError}</div>
        )}

        <div className="pdf-scroller" ref={scrollerRef}>
          <div className="pdf-pages" style={{ '--zoom': zoom } as React.CSSProperties}>
            {pages.map((pageNumber) => (
              <PdfPage
                key={`${document.fingerprints[0]}-${pageNumber}`}
                document={document}
                pageNumber={pageNumber}
                scale={zoom}
                shouldRender={shouldRenderPage(pageNumber, currentPage)}
                onError={setRenderError}
              />
            ))}
          </div>
        </div>

        <ZoomControls zoom={zoom} onChange={(value) => setZoom(clampZoom(value))} />
      </section>

      <ChatPanel document={document} docId={docId} currentPage={currentPage} />
    </main>
  )
}
