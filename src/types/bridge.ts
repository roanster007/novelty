export interface SelectedPdf {
  name: string
  data: Uint8Array
}

export type OpenPdfResult =
  | { status: 'selected'; file: SelectedPdf }
  | { status: 'cancelled' }
  | { status: 'error'; message: string }

export interface NoveltyBridge {
  openPdf(): Promise<OpenPdfResult>
}
