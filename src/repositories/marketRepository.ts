import { database } from '@/lib/indexeddb/database'
import { marketDataSchema, type MarketData } from '@/schemas/market'
import { getMarketData } from '@/services/api/marketApi'

export const MAX_CACHED_STOCKS = 100

export async function readCachedMarketData(code: string): Promise<MarketData | null> {
  try {
    const cached = marketDataSchema.safeParse(await database.marketData.get(code))
    return cached.success ? cached.data : null
  } catch (error) {
    console.warn('Market data cache could not be read', error)
    return null
  }
}

async function cacheMarketData(data: MarketData) {
  const { marketData } = database
  try {
    await database.transaction('rw', marketData, async () => {
      await marketData.put(data)
      const excess = (await marketData.count()) - MAX_CACHED_STOCKS
      if (excess > 0) await marketData.orderBy('fetchedAt').limit(excess).delete()
    })
  } catch (error) {
    console.warn('Market data could not be cached', error)
  }
}

export async function refreshMarketData(code: string): Promise<MarketData> {
  const data = await getMarketData(code)
  await cacheMarketData(data)
  return data
}
