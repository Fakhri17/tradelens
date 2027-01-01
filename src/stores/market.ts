import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import { INDEX_CODE } from '@/config/stocks'
import { getMarketConditions } from '@/core/market/condition'
import { isCacheFresh } from '@/core/market/dataStatus'
import {
  loadMarketData,
  readCachedMarketData,
  refreshMarketData,
} from '@/repositories/marketRepository'
import type { MarketData } from '@/schemas/market'

const toMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : 'Terjadi kesalahan. Coba lagi.'

export const useMarketStore = defineStore('market', () => {
  const data = shallowRef<MarketData | null>(null)
  const error = ref<string | null>(null)
  const isLoading = ref(false)
  const index = shallowRef<MarketData | null>(null)
  const indexError = ref<string | null>(null)
  const conditions = computed(() => getMarketConditions(index.value))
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
        error.value = toMessage(cause)
      }
    } finally {
      if (request === latestRequest) isLoading.value = false
    }
  }

  async function loadIndex(options?: { refresh: boolean }) {
    try {
      index.value = await loadMarketData(INDEX_CODE, options)
      indexError.value = null
    } catch (cause) {
      index.value ??= await readCachedMarketData(INDEX_CODE)
      indexError.value = toMessage(cause)
    }
  }

  return { data, error, isLoading, load, index, indexError, conditions, loadIndex }
})
