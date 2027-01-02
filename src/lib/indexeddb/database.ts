import { Dexie, type EntityTable } from 'dexie'

import type { BacktestRecord } from '@/schemas/backtest'
import type { BrokerSummary } from '@/schemas/broker'
import type { JournalEntry } from '@/schemas/journal'
import type { MarketData } from '@/schemas/market'
import type { Settings } from '@/schemas/settings'

export const database = new Dexie('tradelens') as Dexie & {
  marketData: EntityTable<MarketData, 'code'>
  settings: EntityTable<Settings & { id: 'current' }, 'id'>
  backtests: EntityTable<BacktestRecord, 'id'>
  watchlist: EntityTable<{ code: string; note?: string }, 'code'>
  journal: EntityTable<JournalEntry, 'id'>
  brokers: EntityTable<BrokerSummary & { id: string }, 'id'>
}

database.version(1).stores({ marketData: 'code, fetchedAt' })
database.version(2).stores({ settings: 'id' })
database.version(3).stores({ backtests: '++id' })
database.version(4).stores({ watchlist: 'code' })
database.version(5).stores({ journal: '++id' })
database.version(6).stores({ brokers: 'id' })
