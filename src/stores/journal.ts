import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import { deleteJournalEntry, readJournal, saveJournalEntry } from '@/repositories/journalRepository'
import type { JournalEntry } from '@/schemas/journal'

export const useJournalStore = defineStore('journal', () => {
  const entries = shallowRef<JournalEntry[] | null>(null)
  const error = ref<string | null>(null)

  async function load() {
    try {
      entries.value = await readJournal()
      error.value = null
    } catch {
      error.value =
        'Jurnal tidak bisa dibuka karena penyimpanan browser ini diblokir atau bermasalah.'
    }
  }

  async function save(entry: JournalEntry) {
    await saveJournalEntry(entry)
    await load()
  }

  async function remove(id: number) {
    await deleteJournalEntry(id)
    await load()
  }

  return { entries, error, load, save, remove }
})
