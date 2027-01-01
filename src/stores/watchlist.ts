import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import {
  addToWatchlist,
  readWatchlist,
  removeFromWatchlist,
} from '@/repositories/watchlistRepository'

export const useWatchlistStore = defineStore('watchlist', () => {
  const codes = shallowRef<string[] | null>(null)
  const error = ref<string | null>(null)

  async function load() {
    codes.value = await readWatchlist()
  }

  async function toggle(code: string) {
    if (!codes.value) return
    const isListed = codes.value.includes(code)
    codes.value = isListed ? codes.value.filter((other) => other !== code) : [...codes.value, code]
    try {
      await (isListed ? removeFromWatchlist(code) : addToWatchlist(code))
      error.value = null
    } catch {
      error.value =
        'Perubahan watchlist tidak bisa disimpan di browser ini, jadi hilang setelah halaman ditutup.'
    }
  }

  return { codes, error, load, toggle }
})
