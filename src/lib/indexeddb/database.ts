import { Dexie, type EntityTable } from 'dexie'

import type { BacktestRecord } from '@/schemas/backtest'
import type { MarketData } from '@/schemas/market'
import type { Settings } from '@/schemas/settings'

export const database = new Dexie('tradelens') as Dexie & {
  marketData: EntityTable<MarketData, 'code'>
  settings: EntityTable<Settings & { id: 'current' }, 'id'>
  backtests: EntityTable<BacktestRecord, 'id'>
  watchlist: EntityTable<{ code: string }, 'code'>
}

database.version(1).stores({ marketData: 'code, fetchedAt' })
database.version(2).stores({ settings: 'id' })
database.version(3).stores({ backtests: '++id' })
database.version(4).stores({ watchlist: 'code' })
