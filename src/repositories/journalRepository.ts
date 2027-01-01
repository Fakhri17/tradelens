import { database } from '@/lib/indexeddb/database'
import { journalEntrySchema, type JournalEntry } from '@/schemas/journal'

export async function readJournal(): Promise<JournalEntry[]> {
  const stored = await database.journal.toArray()
  return stored
    .flatMap((entry) => journalEntrySchema.safeParse(entry).data ?? [])
    .sort((a, b) => b.entryAt.localeCompare(a.entryAt) || b.id! - a.id!)
}

export async function saveJournalEntry(entry: JournalEntry): Promise<void> {
  await database.journal.put({ ...entry })
}

export async function deleteJournalEntry(id: number): Promise<void> {
  await database.journal.delete(id)
}
