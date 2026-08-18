import type { ModelSettings, SaveModelSettingsInput } from './models'
import type { Context, CreateContextInput, MergeContextInput } from './context'

export interface SelectedPdf {
  name: string
  docId: string
  data: Uint8Array
}

export type OpenPdfResult =
  | { status: 'selected'; file: SelectedPdf }
  | { status: 'cancelled' }
  | { status: 'error'; message: string }

export interface NoveltyBridge {
  openPdf(): Promise<OpenPdfResult>
  getModelSettings(): Promise<ModelSettings | null>
  saveModelSettings(input: SaveModelSettingsInput): Promise<ModelSettings>
  clearModelSettings(): Promise<void>
  listContexts(docId: string): Promise<Context[]>
  createContext(input: CreateContextInput): Promise<Context>
  mergeContext(input: MergeContextInput): Promise<Context>
}
