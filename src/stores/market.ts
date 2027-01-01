import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import type { MarketData } from '@/schemas/market'
import { getMarketData } from '@/services/api/marketApi'

export const useMarketStore = defineStore('market', () => {
  const data = shallowRef<MarketData | null>(null)
  const error = ref<string | null>(null)
  const isLoading = ref(false)
  let latestRequest = 0

  async function load(code: string) {
    const request = ++latestRequest
    if (data.value?.code !== code) data.value = null
    error.value = null
    isLoading.value = true

    try {
      const result = await getMarketData(code)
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
