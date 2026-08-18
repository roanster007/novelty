import { useCallback, useEffect, useState } from 'react'
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { Dashboard } from './components/Dashboard'
import { PdfReader } from './components/PdfReader'
import type { SelectedPdf } from './types/bridge'

GlobalWorkerOptions.workerSrc = workerUrl

type DocumentState =
  | { status: 'empty' }
  | { status: 'loading'; fileName: string }
  | { status: 'ready'; fileName: string; docId: string; document: PDFDocumentProxy }
  | { status: 'error'; message: string }

function documentErrorMessage(error: unknown) {
  if (error instanceof Error) {
    if (error.name === 'PasswordException') {
      return 'This PDF is password protected. Password entry is not available in this milestone.'
    }
    if (error.name === 'InvalidPDFException' || error.name === 'MissingPDFException') {
      return 'This file is not a valid PDF or could not be read.'
    }
  }
  return 'Novelty could not render this PDF. Try opening a different document.'
}

export function App() {
  const [selectedFile, setSelectedFile] = useState<SelectedPdf | null>(null)
  const [pickerError, setPickerError] = useState<string | null>(null)
  const [documentState, setDocumentState] = useState<DocumentState>({ status: 'empty' })

  const openPdf = useCallback(async () => {
    setPickerError(null)
    const result = await window.novelty.openPdf()
    if (result.status === 'selected') setSelectedFile(result.file)
    if (result.status === 'error') setPickerError(result.message)
  }, [])

  useEffect(() => {
    if (!selectedFile) return

    let active = true
    const task = getDocument({ data: selectedFile.data })
    setDocumentState({ status: 'loading', fileName: selectedFile.name })

    void task.promise
      .then(async (document) => {
        if (!active) return
        setDocumentState({ status: 'ready', fileName: selectedFile.name, docId: selectedFile.docId, document })
      })
      .catch((error: unknown) => {
        if (active) setDocumentState({ status: 'error', message: documentErrorMessage(error) })
      })

    return () => {
      active = false
      void task.destroy()
    }
  }, [selectedFile])

  if (documentState.status === 'empty') {
    return <Dashboard error={pickerError} onOpen={openPdf} />
  }

  if (documentState.status === 'loading') {
    return (
      <main className="centered-state" aria-live="polite">
        <div className="brand-mark brand-mark--small">N</div>
        <span className="loader" aria-hidden="true" />
        <p>Preparing {documentState.fileName}</p>
      </main>
    )
  }

  if (documentState.status === 'error') {
    return (
      <main className="centered-state">
        <p className="eyebrow">We hit a paper jam</p>
        <h1>That document wouldn’t open.</h1>
        <p className="state-copy">{documentState.message}</p>
        {pickerError && <p className="inline-error" role="alert">{pickerError}</p>}
        <button className="button button--primary" onClick={openPdf}>Choose another PDF</button>
      </main>
    )
  }

  return (
    <PdfReader
      document={documentState.document}
      docId={documentState.docId}
      fileName={documentState.fileName}
      pickerError={pickerError}
      onOpen={openPdf}
    />
  )
}
