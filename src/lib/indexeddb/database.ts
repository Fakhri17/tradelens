import { Dexie, type EntityTable } from 'dexie'

import type { MarketData } from '@/schemas/market'
import type { Settings } from '@/schemas/settings'

export const database = new Dexie('tradelens') as Dexie & {
  marketData: EntityTable<MarketData, 'code'>
  settings: EntityTable<Settings & { id: 'current' }, 'id'>
}

database.version(1).stores({ marketData: 'code, fetchedAt' })
database.version(2).stores({ settings: 'id' })
