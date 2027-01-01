import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import { isCacheFresh } from '@/core/market/dataStatus'
import { readCachedMarketData, refreshMarketData } from '@/repositories/marketRepository'
import type { MarketData } from '@/schemas/market'

export const useMarketStore = defineStore('market', () => {
  const data = shallowRef<MarketData | null>(null)
  const error = ref<string | null>(null)
  const isLoading = ref(false)
  let latestRequest = 0

  async function load(code: string, { refresh = false } = {}) {
    const request = ++latestRequest
    if (data.value?.code !== code) data.value = null
    error.value = null
    isLoading.value = true

    try {
      const cached = await readCachedMarketData(code)
      if (request !== latestRequest) return
      data.value ??= cached
      if (!refresh && cached && isCacheFresh(cached, Date.now())) return

      const result = await refreshMarketData(code)
      if (request === latestRequest) data.value = result
    } catch (cause) {
      if (request === latestRequest) {
        error.value = cause instanceof Error ? cause.message : 'Terjadi kesalahan. Coba lagi.'
      }
    } finally {
      if (request === latestRequest) isLoading.value = false
    }
  }

  return { data, error, isLoading, load }
})
