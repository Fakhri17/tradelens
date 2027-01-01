import { database } from '@/lib/indexeddb/database'
import { stockCodeSchema } from '@/schemas/market'

export async function readWatchlist(): Promise<string[]> {
  try {
    const stored = await database.watchlist.toArray()
    return stored.flatMap(({ code }) => stockCodeSchema.safeParse(code).data ?? [])
  } catch (error) {
    console.warn('Watchlist could not be read', error)
    return []
  }
}

export async function addToWatchlist(code: string): Promise<void> {
  await database.watchlist.put({ code })
}

export async function removeFromWatchlist(code: string): Promise<void> {
  await database.watchlist.delete(code)
}
