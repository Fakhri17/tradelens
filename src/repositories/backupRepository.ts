import type { z } from 'zod'

import { database } from '@/lib/indexeddb/database'
import type { Backup } from '@/schemas/backup'
import { backtestRecordSchema } from '@/schemas/backtest'
import { journalEntrySchema } from '@/schemas/journal'
import { stockCodeSchema } from '@/schemas/market'
import { readNotes } from './watchlistRepository'
import { settingsSchema } from '@/schemas/settings'

const { settings, watchlist, journal, backtests } = database
const tables = [settings, watchlist, journal, backtests]

// Unlike the other readers this one fails when storage is blocked: an empty backup looks complete.
export async function createBackup(): Promise<{ backup: Backup; damagedCount: number }> {
  let damagedCount = 0
  function keepValid<Schema extends z.ZodType>(schema: Schema, rows: unknown[]) {
    return rows.flatMap((row): z.infer<Schema>[] => {
      const parsed = schema.safeParse(row)
      if (parsed.success) return [parsed.data]
      damagedCount++
      return []
    })
  }

  return database.transaction('r', tables, async () => {
    const storedSettings = keepValid(settingsSchema, await settings.toArray())
    const codes = (await watchlist.toArray()).map(({ code }) => code)
    const backup: Backup = {
      app: 'tradelens',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: storedSettings[0] ?? settingsSchema.parse({}),
      watchlist: keepValid(stockCodeSchema, codes),
      notes: Object.fromEntries(await readNotes()),
      journal: keepValid(journalEntrySchema, await journal.toArray()),
      backtests: keepValid(backtestRecordSchema, await backtests.toArray()),
    }
    return { backup, damagedCount }
  })
}

// Everything happens in one transaction, so a failure leaves the current data as it was.
export async function restoreBackup(backup: Backup): Promise<void> {
  await database.transaction('rw', tables, async () => {
    await Promise.all(tables.map((table) => table.clear()))
    await settings.put({ ...backup.settings, id: 'current' })
    await watchlist.bulkPut(backup.watchlist.map((code) => ({ code, note: backup.notes[code] })))
    await journal.bulkAdd(backup.journal)
    await backtests.bulkAdd(backup.backtests)
  })
}
