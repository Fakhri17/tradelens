import { database } from '@/lib/indexeddb/database'
import { backtestRecordSchema, type BacktestRecord } from '@/schemas/backtest'

export async function readBacktestRecords(): Promise<BacktestRecord[]> {
  try {
    const stored = await database.backtests.toArray()
    return stored
      .flatMap((record) => backtestRecordSchema.safeParse(record).data ?? [])
      .sort((a, b) => b.testedAt.localeCompare(a.testedAt))
  } catch (error) {
    console.warn('Backtest records could not be read', error)
    return []
  }
}

export async function saveBacktestRecord(record: BacktestRecord): Promise<void> {
  await database.backtests.add({ ...record })
}
