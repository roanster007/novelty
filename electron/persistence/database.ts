import { Level } from 'level'
import type { AbstractBatchOperation } from 'abstract-level'

export type DatabaseValue = unknown
export type DatabaseBatchOperation = AbstractBatchOperation<Level<string, DatabaseValue>, string, DatabaseValue>

export interface KeyValueDatabase {
  get<T>(key: string): Promise<T | undefined>
  put(key: string, value: DatabaseValue): Promise<void>
  del(key: string): Promise<void>
  batch(operations: DatabaseBatchOperation[]): Promise<void>
  entries<T>(prefix: string): Promise<Array<[string, T]>>
  close(): Promise<void>
}

export class NoveltyDatabase implements KeyValueDatabase {
  private readonly database: Level<string, DatabaseValue>

  constructor(location: string) {
    this.database = new Level(location, { valueEncoding: 'json' })
  }

  async get<T>(key: string) {
    try {
      return (await this.database.get(key)) as T
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'LEVEL_NOT_FOUND') return undefined
      throw error
    }
  }

  async put(key: string, value: DatabaseValue) {
    await this.database.put(key, value)
  }

  async del(key: string) {
    await this.database.del(key)
  }

  async batch(operations: DatabaseBatchOperation[]) {
    await this.database.batch(operations)
  }

  async entries<T>(prefix: string) {
    const values: Array<[string, T]> = []
    for await (const [key, value] of this.database.iterator({
      gte: prefix,
      lt: `${prefix}\uffff`,
    })) {
      values.push([key, value as T])
    }
    return values
  }

  async close() {
    await this.database.close()
  }
}
