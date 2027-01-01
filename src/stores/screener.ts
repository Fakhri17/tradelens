import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import {
  loadMarketDataBatch,
  readCachedMarketData,
  type LoadFailure,
} from '@/repositories/marketRepository'
import type { MarketData } from '@/schemas/market'
import { useMarketStore } from './market'

export const useScreenerStore = defineStore('screener', () => {
  const stocks = shallowRef(new Map<string, MarketData | null>())
  const failures = shallowRef<LoadFailure[]>([])
  const progress = ref<{ done: number; total: number } | null>(null)
  let latestRequest = 0

  async function scan(codes: string[], options?: { refresh: boolean }) {
    const request = ++latestRequest
    const isCancelled = () => request !== latestRequest
    progress.value = { done: 0, total: codes.length }

    await useMarketStore().loadIndex(options)
    const batch = await loadMarketDataBatch(
      codes,
      (done) => {
        if (!isCancelled()) progress.value = { done, total: codes.length }
      },
      isCancelled,
      options,
    )
    const earlier = await Promise.all(
      batch.failures.map(async ({ code }) => [code, await readCachedMarketData(code)] as const),
    )
    if (isCancelled()) return

    const loaded = batch.datasets.map((data) => [data.code, data] as const)
    stocks.value = new Map([...stocks.value, ...loaded, ...earlier])
    failures.value = batch.failures
    progress.value = null
  }

  function cancel() {
    latestRequest++
    progress.value = null
  }

  return { stocks, failures, progress, scan, cancel }
})
