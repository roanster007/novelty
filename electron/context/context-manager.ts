import type { KeyValueDatabase } from '../persistence/database'
import type { TextGenerator } from '../ai/text-generator'
import { getPromptToMergeContexts, validatePageRange } from '../../src/services/prompt-manager'
import type { Context, CreateContextInput, MergeContextInput } from '../../src/types/context'

const NEXT_ID_KEY = 'meta:next-context-id'

function tempKey(docId: string, startPage: number, endPage: number) {
  return `context:${docId}:temp:${startPage}:${endPage}`
}

function globalKey(docId: string) {
  return `context:${docId}:global`
}

function contextPrefix(docId: string) {
  return `context:${docId}:`
}

export class ContextManager {
  constructor(
    private readonly database: KeyValueDatabase,
    private readonly generator: TextGenerator,
  ) {}

  private async allocateId() {
    const nextId = (await this.database.get<number>(NEXT_ID_KEY)) ?? 1
    await this.database.put(NEXT_ID_KEY, nextId + 1)
    return nextId
  }

  async list(docId: string) {
    if (!docId) return []
    const entries = await this.database.entries<Context>(contextPrefix(docId))
    return entries
      .map(([, context]) => context)
      .sort((a, b) => Number(b.isGlobal) - Number(a.isGlobal) || a.startPage - b.startPage)
  }

  async getContext(docId: string, startPage: number, endPage: number) {
    return (await this.database.get<Context>(tempKey(docId, startPage, endPage))) ?? null
  }

  async getGlobalContext(docId: string) {
    return (await this.database.get<Context>(globalKey(docId))) ?? null
  }

  async getById(docId: string, contextId: number) {
    return (await this.list(docId)).find((context) => context.id === contextId) ?? null
  }

  async setTempContext(docId: string, startPage: number, endPage: number, context: string) {
    const existing = await this.getContext(docId, startPage, endPage)
    const value: Context = {
      id: existing?.id ?? (await this.allocateId()),
      docId,
      startPage,
      endPage,
      context,
      isGlobal: false,
    }
    await this.database.put(tempKey(docId, startPage, endPage), value)
    return value
  }

  async createContext(input: CreateContextInput) {
    if (!input.docId) throw new Error('Document identity is required.')
    validatePageRange(input.startPage, input.endPage, input.pageCount)
    if (!input.prompt.trim()) throw new Error('Extracted PDF text is required.')
    if (input.prompt.length > 250_000) throw new Error('The extracted page text is too large for one context.')
    const generated = await this.generator.generate(input.prompt, 1400)
    return this.setTempContext(input.docId, input.startPage, input.endPage, generated)
  }

  async mergeContext(input: MergeContextInput) {
    const contexts = await this.list(input.docId)
    const temp = contexts.find((context) => !context.isGlobal && context.id === input.tempContextId)
    if (!temp) throw new Error('The temporary context no longer exists.')
    const existingGlobal = contexts.find((context) => context.isGlobal) ?? null
    const consolidated = await this.generator.generate(getPromptToMergeContexts(existingGlobal, temp), 1800)
    const global: Context = {
      id: existingGlobal?.id ?? (await this.allocateId()),
      docId: input.docId,
      startPage: Math.min(existingGlobal?.startPage ?? temp.startPage, temp.startPage),
      endPage: Math.max(existingGlobal?.endPage ?? temp.endPage, temp.endPage),
      context: consolidated,
      isGlobal: true,
    }
    await this.database.batch([
      { type: 'put', key: globalKey(input.docId), value: global },
      { type: 'del', key: tempKey(input.docId, temp.startPage, temp.endPage) },
    ])
    return global
  }
}
