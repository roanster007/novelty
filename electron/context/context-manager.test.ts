import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { NoveltyDatabase } from '../persistence/database'
import { ContextManager } from './context-manager'
import type { TextGenerator } from '../ai/text-generator'

describe('ContextManager', () => {
  let location: string
  let database: NoveltyDatabase
  let generate: ReturnType<typeof vi.fn>
  let manager: ContextManager

  beforeEach(async () => {
    location = await mkdtemp(path.join(tmpdir(), 'novelty-context-'))
    database = new NoveltyDatabase(location)
    generate = vi.fn()
    manager = new ContextManager(database, { generate } as TextGenerator)
  })

  afterEach(async () => {
    await database.close()
    await rm(location, { recursive: true, force: true })
  })

  it('creates monotonic IDs and isolates contexts by document', async () => {
    generate.mockResolvedValueOnce('First summary').mockResolvedValueOnce('Second summary')
    const first = await manager.createContext({ docId: '101', startPage: 1, endPage: 3, pageCount: 10, prompt: 'one' })
    const second = await manager.createContext({ docId: '202', startPage: 1, endPage: 3, pageCount: 10, prompt: 'two' })

    expect(first.id).toBe(1)
    expect(second.id).toBe(2)
    expect(await manager.list('101')).toEqual([first])
    expect(await manager.list('202')).toEqual([second])
  })

  it('regenerates an exact range without changing its ID', async () => {
    generate.mockResolvedValueOnce('Old summary').mockResolvedValueOnce('New summary')
    const original = await manager.createContext({ docId: '101', startPage: 4, endPage: 8, pageCount: 10, prompt: 'old' })
    const updated = await manager.createContext({ docId: '101', startPage: 4, endPage: 8, pageCount: 10, prompt: 'new' })

    expect(updated.id).toBe(original.id)
    expect(updated.context).toBe('New summary')
    expect(await manager.getContext('101', 4, 8)).toEqual(updated)
  })

  it('validates one-based ranges and the 20 page bucket limit', async () => {
    await expect(
      manager.createContext({ docId: '101', startPage: 0, endPage: 2, pageCount: 30, prompt: 'text' }),
    ).rejects.toThrow('between 1 and 30')
    await expect(
      manager.createContext({ docId: '101', startPage: 1, endPage: 21, pageCount: 30, prompt: 'text' }),
    ).rejects.toThrow('at most 20 pages')
    expect(generate).not.toHaveBeenCalled()
  })

  it('consolidates temp context into global and deletes the temp atomically', async () => {
    generate.mockResolvedValueOnce('Pages 1-5').mockResolvedValueOnce('Global pages 1-5')
    const temp = await manager.createContext({ docId: '101', startPage: 1, endPage: 5, pageCount: 20, prompt: 'text' })
    const global = await manager.mergeContext({ docId: '101', tempContextId: temp.id })

    expect(global).toMatchObject({ id: 2, docId: '101', startPage: 1, endPage: 5, isGlobal: true })
    expect(await manager.getGlobalContext('101')).toEqual(global)
    expect(await manager.getContext('101', 1, 5)).toBeNull()
  })

  it('expands an existing global range when another bucket is merged', async () => {
    generate
      .mockResolvedValueOnce('Pages 5-8')
      .mockResolvedValueOnce('Global pages 5-8')
      .mockResolvedValueOnce('Pages 1-3')
      .mockResolvedValueOnce('Global pages 1-8')
    const first = await manager.createContext({ docId: '101', startPage: 5, endPage: 8, pageCount: 20, prompt: 'one' })
    const originalGlobal = await manager.mergeContext({ docId: '101', tempContextId: first.id })
    const second = await manager.createContext({ docId: '101', startPage: 1, endPage: 3, pageCount: 20, prompt: 'two' })
    const updatedGlobal = await manager.mergeContext({ docId: '101', tempContextId: second.id })

    expect(updatedGlobal).toMatchObject({ id: originalGlobal.id, startPage: 1, endPage: 8, context: 'Global pages 1-8' })
  })

  it('preserves both entries when consolidation fails', async () => {
    generate.mockResolvedValueOnce('Pages 1-5').mockResolvedValueOnce('Global pages 1-5')
    const first = await manager.createContext({ docId: '101', startPage: 1, endPage: 5, pageCount: 20, prompt: 'one' })
    await manager.mergeContext({ docId: '101', tempContextId: first.id })
    generate.mockResolvedValueOnce('Pages 6-10').mockRejectedValueOnce(new Error('provider failed'))
    const second = await manager.createContext({ docId: '101', startPage: 6, endPage: 10, pageCount: 20, prompt: 'two' })

    await expect(manager.mergeContext({ docId: '101', tempContextId: second.id })).rejects.toThrow('provider failed')
    expect(await manager.getContext('101', 6, 10)).toEqual(second)
    expect((await manager.getGlobalContext('101'))?.context).toBe('Global pages 1-5')
  })
})
