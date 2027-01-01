import { Dexie, type EntityTable } from 'dexie'

import type { MarketData } from '@/schemas/market'

export const database = new Dexie('tradelens') as Dexie & {
  marketData: EntityTable<MarketData, 'code'>
}

database.version(1).stores({ marketData: 'code, fetchedAt' })
