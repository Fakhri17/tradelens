import { database } from '@/lib/indexeddb/database'
import { noteSchema, stockCodeSchema } from '@/schemas/market'

export async function readWatchlist(): Promise<string[]> {
  try {
    const stored = await database.watchlist.toArray()
    return stored.flatMap(({ code }) => stockCodeSchema.safeParse(code).data ?? [])
  } catch (error) {
    console.warn('Watchlist could not be read', error)
    return []
  }
}

export async function readNotes(): Promise<Map<string, string>> {
  const stored = await database.watchlist.toArray()
  return new Map(
    stored.flatMap(({ code, note }) => {
      const text = noteSchema.safeParse(note).data
      return text && stockCodeSchema.safeParse(code).success ? [[code, text] as const] : []
    }),
  )
}

export async function addToWatchlist(code: string, note?: string): Promise<void> {
  await database.watchlist.put({ code, note })
}

export async function removeFromWatchlist(code: string): Promise<void> {
  await database.watchlist.delete(code)
}
