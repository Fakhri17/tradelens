import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import { lq45 } from '@/config/stocks'
import type { Period } from '@/core/backtest/execution'
import {
  compareStrategies,
  runBacktest,
  splitPeriod,
  type PeriodResult,
  type StrategyComparison,
} from '@/core/backtest/runBacktest'
import type { MarketConditions } from '@/core/market/condition'
import { getMinimumCandles } from '@/core/strategies/strategies'
import { readBacktestRecords, saveBacktestRecord } from '@/repositories/backtestRepository'
import { loadMarketDataBatch, type LoadFailure } from '@/repositories/marketRepository'
import type { BacktestRecord } from '@/schemas/backtest'
import type { MarketData } from '@/schemas/market'
import type { Settings } from '@/schemas/settings'
import type { StrategyName } from '@/schemas/strategy'
import { useMarketStore } from './market'

export const LQ45_SCOPE = 'LQ45'

interface BacktestRun {
  strategy: StrategyName
  scope: string
  settings: Settings
  datasets: MarketData[]
  failures: LoadFailure[]
  conditions: MarketConditions
  periods: { inSample: Period; outOfSample: Period }
  inSample: PeriodResult
  outOfSample: PeriodResult | null
  comparison: StrategyComparison | null
}

export const useBacktestStore = defineStore('backtest', () => {
  const run = shallowRef<BacktestRun | null>(null)
  const records = shallowRef<BacktestRecord[]>([])
  const progress = ref<{ done: number; total: number } | null>(null)
  const error = ref<string | null>(null)
  let latestRequest = 0

  async function loadRecords() {
    records.value = await readBacktestRecords()
  }

  async function start(strategy: StrategyName, scope: string, settings: Settings) {
    const request = ++latestRequest
    const codes = scope === LQ45_SCOPE ? lq45.codes : [scope]
    const isCancelled = () => request !== latestRequest
    run.value = null
    error.value = null
    progress.value = { done: 0, total: codes.length }

    const market = useMarketStore()
    if (settings.general.rejectBearishMarket) await market.loadIndex()
    if (isCancelled()) return
    const { conditions, index } = market
    if (settings.general.rejectBearishMarket && !index) {
      progress.value = null
      error.value = `Filter IHSG aktif, tapi data IHSG tidak bisa diambil. ${market.indexError}`
      return
    }

    const { datasets, failures } = await loadMarketDataBatch(
      codes,
      (done) => {
        if (!isCancelled()) progress.value = { done, total: codes.length }
      },
      isCancelled,
    )
    if (isCancelled()) return

    progress.value = null
    const periods = splitPeriod(datasets)
    const inSample =
      periods && runBacktest(strategy, datasets, settings, periods.inSample, conditions)
    if (!periods || !inSample?.firstTestedDate) {
      const minimum = getMinimumCandles(strategy, settings)
      error.value =
        failures[0]?.message ??
        `Riwayat harganya terlalu pendek. Uji baru bisa dimulai setelah ${minimum} hari bursa.`
      return
    }
    run.value = {
      strategy,
      scope,
      settings,
      datasets,
      failures,
      conditions,
      periods,
      inSample,
      outOfSample: null,
      comparison: compareStrategies(datasets, settings, periods.inSample, conditions),
    }
  }

  function cancel() {
    latestRequest++
    progress.value = null
  }

  async function testOutOfSample() {
    const current = run.value
    if (!current || current.outOfSample) return
    const { strategy, scope, settings, datasets, conditions, periods, inSample } = current
    const outOfSample = runBacktest(strategy, datasets, settings, periods.outOfSample, conditions)
    run.value = { ...current, outOfSample }

    const record: BacktestRecord = {
      strategy,
      scope,
      testedAt: new Date().toISOString(),
      splitDate: periods.outOfSample.from,
      lastDate: periods.outOfSample.to,
      settings,
      inSample: inSample.metrics,
      outOfSample: outOfSample.metrics,
    }
    records.value = [record, ...records.value]
    await saveBacktestRecord(record)
  }

  return { run, records, progress, error, loadRecords, start, cancel, testOutOfSample }
})
