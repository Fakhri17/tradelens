import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import {
  addToWatchlist,
  readNotes,
  readWatchlist,
  removeFromWatchlist,
} from '@/repositories/watchlistRepository'

export const useWatchlistStore = defineStore('watchlist', () => {
  const codes = shallowRef<string[] | null>(null)
  const notes = shallowRef(new Map<string, string>())
  const error = ref<string | null>(null)

  async function load() {
    codes.value = await readWatchlist()
    notes.value = await readNotes().catch(() => new Map())
  }

  async function saveNote(code: string, note: string) {
    notes.value = new Map(notes.value).set(code, note)
    try {
      await addToWatchlist(code, note)
      error.value = null
    } catch {
      error.value =
        'Catatan tidak bisa disimpan di browser ini, jadi hilang setelah halaman ditutup.'
    }
  }

  async function toggle(code: string) {
    if (!codes.value) return
    const isListed = codes.value.includes(code)
    codes.value = isListed ? codes.value.filter((other) => other !== code) : [...codes.value, code]
    try {
      await (isListed ? removeFromWatchlist(code) : addToWatchlist(code, notes.value.get(code)))
      error.value = null
    } catch {
      error.value =
        'Perubahan favorit tidak bisa disimpan di browser ini, jadi hilang setelah halaman ditutup.'
    }
  }

  return { codes, notes, error, load, toggle, saveNote }
})
