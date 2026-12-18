import { Inject, Injectable, OnModuleInit } from '@nestjs/common'
import { POOL } from '../config'
import { Queryable } from './mappers'
import { SCHEMA_SQL } from './schema'
import { seedIfEmpty } from './seed'

export function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function waitForDatabase(
  db: Queryable,
  attempts = 10,
  sleep: (ms: number) => Promise<void> = pause,
): Promise<void> {
  let last: unknown
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await db.query('SELECT 1')
      return
    } catch (error) {
      last = error
      await sleep(300)
    }
  }
  throw last instanceof Error ? last : new Error('Database unavailable')
}

export async function prepareDatabase(
  db: Queryable,
  sleep?: (ms: number) => Promise<void>,
): Promise<void> {
  await waitForDatabase(db, 10, sleep)
  await db.query(SCHEMA_SQL)
  await seedIfEmpty(db)
}

@Injectable()
export class DatabaseBootstrap implements OnModuleInit {
  constructor(@Inject(POOL) private readonly db: Queryable) {}

  async onModuleInit(): Promise<void> {
    await prepareDatabase(this.db)
  }
}
