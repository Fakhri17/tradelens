import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import {
  loadMarketDataBatch,
  readCachedMarketData,
  type LoadFailure,
} from '@/repositories/marketRepository'
import { screenStock } from '@/core/screener/screener'
import type { MarketData, Quote } from '@/schemas/market'
import { strategyNameSchema, type StrategyName } from '@/schemas/strategy'
import { getQuotes } from '@/services/api/marketApi'
import { useMarketStore } from './market'
import { useSettingsStore } from './settings'

export const useScreenerStore = defineStore('screener', () => {
  const stocks = shallowRef(new Map<string, MarketData | null>())
  const failures = shallowRef<LoadFailure[]>([])
  const progress = ref<{ done: number; total: number } | null>(null)
  const quotes = shallowRef(new Map<string, Quote>())
  const quotesError = ref<string | null>(null)
  const areQuotesLoading = ref(false)
  let latestRequest = 0

  async function loadQuotes(options?: { refresh: boolean }) {
    areQuotesLoading.value = true
    try {
      quotes.value = new Map((await getQuotes(options)).map((quote) => [quote.code, quote]))
      quotesError.value = null
    } catch (cause) {
      quotesError.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      areQuotesLoading.value = false
    }
  }

  async function scan(codes: string[], options?: { refresh: boolean }) {
    const request = ++latestRequest
    const isCancelled = () => request !== latestRequest
    progress.value = { done: 0, total: codes.length }

    await useMarketStore().loadIndex(options)
    const batch = await loadMarketDataBatch(
      codes,
      (done, data) => {
        if (isCancelled()) return
        progress.value = { done, total: codes.length }
        if (data) stocks.value = new Map(stocks.value).set(data.code, data)
      },
      isCancelled,
      options,
    )
    const earlier = await Promise.all(
      batch.failures.map(async ({ code }) => [code, await readCachedMarketData(code)] as const),
    )
    if (isCancelled()) return

    stocks.value = new Map([...stocks.value, ...earlier])
    failures.value = batch.failures
    progress.value = null
  }

  const hasScanned = (codes: string[]) => codes.every((code) => stocks.value.has(code))

  function getRows(strategy: StrategyName, codes: string[], now: number) {
    const { settings } = useSettingsStore()
    const { conditions } = useMarketStore()
    return codes.map((code) =>
      screenStock(strategy, code, stocks.value.get(code) ?? null, settings, conditions, now),
    )
  }

  function getSignals(codes: string[], now: number) {
    return strategyNameSchema.options.flatMap((strategy) =>
      getRows(strategy, codes, now)
        .filter(({ status }) => status === 'met')
        .map(({ code }) => ({ code, strategy })),
    )
  }

  function cancel() {
    latestRequest++
    progress.value = null
  }

  return {
    stocks,
    failures,
    progress,
    quotes,
    quotesError,
    areQuotesLoading,
    loadQuotes,
    scan,
    hasScanned,
    getRows,
    getSignals,
    cancel,
  }
})
