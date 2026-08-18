export interface Context {
  id: number
  docId: string
  startPage: number
  endPage: number
  context: string
  isGlobal: boolean
}

export interface CreateContextInput {
  docId: string
  startPage: number
  endPage: number
  pageCount: number
  prompt: string
}

export interface MergeContextInput {
  docId: string
  tempContextId: number
}
