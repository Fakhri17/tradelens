import type { Metrics } from '../../schemas/backtest'
import type { MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import { strategyNameSchema, type StrategyName } from '../../schemas/strategy'
import type { MarketConditions } from '../market/condition'
import { getClosedCandles } from '../market/dataStatus'
import { evaluatePositions, type EquityPoint } from '../metrics/metrics'
import { getMinimumCandles } from '../strategies/strategies'
import { backtestStock, type SkippedSignal, type Trade } from './backtestStock'
import type { Period } from './execution'

const IN_SAMPLE_SHARE = 0.7

export interface PeriodResult {
  period: Period
  firstTestedDate: string | null
  untestedCodes: string[]
  trades: Trade[]
  openTrades: Trade[]
  skipped: SkippedSignal[]
  metrics: Metrics
  equity: EquityPoint[]
  buyAndHold: { metrics: Metrics; equity: EquityPoint[] }
}

const uniqueSorted = (dates: string[]) => [...new Set(dates)].sort()

// Split by date before any warm-up, so the cut-off is the same for every strategy and setting.
export function splitPeriod(
  datasets: MarketData[],
): { inSample: Period; outOfSample: Period } | null {
  const dates = uniqueSorted(
    datasets.flatMap((data) => getClosedCandles(data).map(({ date }) => date)),
  )
  const split = Math.floor(dates.length * IN_SAMPLE_SHARE)
  if (split === 0) return null
  return {
    inSample: { from: dates[0]!, to: dates[split - 1]! },
    outOfSample: { from: dates[split]!, to: dates.at(-1)! },
  }
}

export function runBacktest(
  strategy: StrategyName,
  datasets: MarketData[],
  settings: Settings,
  period: Period,
  conditions: MarketConditions,
): PeriodResult {
  const runs = datasets.map((data) => ({
    code: data.code,
    ...backtestStock(strategy, data, settings, period, conditions),
  }))
  const allTrades = runs
    .flatMap(({ trades }) => trades)
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.code.localeCompare(b.code))
  const trades = allTrades.filter(({ exitReason }) => exitReason !== 'open')
  const holdings = runs.flatMap(({ buyAndHold }) => buyAndHold ?? [])
  const testedDates = runs.flatMap((run) => run.testedDates)
  const dates = uniqueSorted(testedDates)
  const capitalPerStock = settings.backtest.capitalPerStockMillion * 1_000_000

  return {
    period,
    firstTestedDate: dates[0] ?? null,
    untestedCodes: runs.flatMap((run) => (run.testedDates.length === 0 ? run.code : [])),
    trades,
    openTrades: allTrades.filter(({ exitReason }) => exitReason === 'open'),
    skipped: runs.flatMap(({ skipped }) => skipped),
    ...evaluatePositions(trades, dates, testedDates.length, capitalPerStock),
    buyAndHold: evaluatePositions(holdings, dates, testedDates.length, capitalPerStock),
  }
}

export interface StrategyComparison {
  period: Period
  strategies: { strategy: StrategyName; metrics: Metrics }[]
  buyAndHold: Metrics
}

// Warm-up lengths differ per strategy, so all of them start on the latest first date.
export function compareStrategies(
  datasets: MarketData[],
  settings: Settings,
  period: Period,
  conditions: MarketConditions,
): StrategyComparison | null {
  const firstDates = strategyNameSchema.options.map(
    (strategy) =>
      uniqueSorted(
        datasets.flatMap(
          (data) =>
            getClosedCandles(data)
              .slice(getMinimumCandles(strategy, settings) - 1)
              .find(({ date }) => date >= period.from && date <= period.to)?.date ?? [],
        ),
      )[0],
  )
  if (firstDates.includes(undefined)) return null
  const shared = { from: uniqueSorted(firstDates as string[]).at(-1)!, to: period.to }
  const runs = strategyNameSchema.options.map((strategy) => ({
    strategy,
    result: runBacktest(strategy, datasets, settings, shared, conditions),
  }))
  return {
    period: shared,
    strategies: runs.map(({ strategy, result }) => ({ strategy, metrics: result.metrics })),
    buyAndHold: runs[0]!.result.buyAndHold.metrics,
  }
}
