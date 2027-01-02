import { computed, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'

import { lq45 } from '@/config/stocks'
import { useWatchlistStore } from '@/stores/watchlist'

// Removed favorites stay listed until the page is left, so a mistake can be undone.
export function useStockCodes() {
  const { codes } = storeToRefs(useWatchlistStore())
  const favorites = shallowRef<string[] | null>(null)
  watch(codes, (value) => (favorites.value ??= value), { immediate: true })
  const allCodes = computed(
    () => favorites.value && [...new Set([...lq45.codes, ...favorites.value])],
  )
  return { favorites, allCodes }
}
