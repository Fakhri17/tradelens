import { isCacheFresh } from '@/core/market/dataStatus'
import { database } from '@/lib/indexeddb/database'
import { marketDataSchema, type MarketData } from '@/schemas/market'
import { getMarketData } from '@/services/api/marketApi'

export const MAX_CACHED_STOCKS = 100
const SIMULTANEOUS_LOADS = 5

export interface LoadFailure {
  code: string
  message: string
}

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

export async function loadMarketData(code: string, { refresh = false } = {}): Promise<MarketData> {
  const cached = refresh ? null : await readCachedMarketData(code)
  return cached && isCacheFresh(cached, Date.now()) ? cached : refreshMarketData(code)
}

export async function loadMarketDataBatch(
  codes: string[],
  onProgress: (done: number, data: MarketData | undefined) => void,
  isCancelled: () => boolean,
  options?: { refresh: boolean },
): Promise<{ datasets: MarketData[]; failures: LoadFailure[] }> {
  const queue = [...codes]
  const loaded = new Map<string, MarketData>()
  const failures: LoadFailure[] = []

  async function loadNext() {
    while (queue.length && !isCancelled()) {
      const code = queue.shift()!
      try {
        loaded.set(code, await loadMarketData(code, options))
      } catch (error) {
        failures.push({ code, message: error instanceof Error ? error.message : String(error) })
      }
      onProgress(loaded.size + failures.length, loaded.get(code))
    }
  }

  await Promise.all(Array.from({ length: SIMULTANEOUS_LOADS }, loadNext))
  return { datasets: codes.flatMap((code) => loaded.get(code) ?? []), failures }
}
