import { Decimal } from 'decimal.js'

import type { Candle, MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { StrategyName } from '../../schemas/strategy'
import type { IndicatorRow } from '../indicators/indicators'
import { countTradingDays, previousTradingDay } from '../market/calendar'
import { getClosedCandles } from '../market/dataStatus'
import type { MarketConditions } from '../market/condition'
import { getPriceLimits } from '../market/priceRules'
import {
  computeStrategyIndicators,
  evaluateCriteria,
  getLevels,
  getMinimumCandles,
  getTradeRules,
  isMet,
} from '../strategies/strategies'
import type { TradeRules } from '../strategies/strategy'
import { simulateBuyAndHold } from './buyAndHold'
import {
  executeBuy,
  executeSell,
  getAffordableShares,
  settle,
  sumDividends,
  type Period,
  type Position,
} from './execution'

// An order larger than this part of a stock's average daily value would move the price itself.
export const MAX_SHARE_OF_DAILY_VALUE = 0.01

export type ExitReason = 'stop' | 'target' | 'time' | 'open'

export interface Trade extends Position {
  signalDate: string
  entryPrice: number
  exitPrice: number
  stop: number | null
  target: number | null
  shares: number
  exitReason: ExitReason
}

export type SkipReason = 'noCandle' | 'suspended' | 'upperLimit' | 'gapUp' | 'tooExpensive'

export interface SkippedSignal {
  code: string
  signalDate: string
  reason: SkipReason
}

export interface StockBacktest {
  testedDates: string[]
  trades: Trade[]
  skipped: SkippedSignal[]
  buyAndHold: Position | null
}

interface ExitPlan {
  stop: number | null
  target: number | null
  targetFromDay: number
  maxHoldingDays: number
  isStopMissed: boolean
}

function findExit(candle: Candle, day: number, plan: ExitPlan) {
  const { open, high, low, close } = candle
  const { targetFromDay, maxHoldingDays, isStopMissed } = plan
  const stop = plan.stop ?? 0
  const target = plan.target ?? Infinity
  const isTargetActive = day >= targetFromDay
  if (isStopMissed) return { reason: 'stop', price: open } as const
  if (day > maxHoldingDays) return { reason: 'time', price: open } as const
  if (isTargetActive && open >= target) return { reason: 'target', price: open } as const
  if (low <= stop) return { reason: 'stop', price: Math.min(open, stop) } as const
  if (isTargetActive && high >= target) return { reason: 'target', price: target } as const
  if (day === maxHoldingDays) return { reason: 'time', price: close } as const
  return null
}

function simulateTrade(
  { code, corporateActions }: MarketData,
  candles: Candle[],
  signalIndex: number,
  last: number,
  indicators: IndicatorRow,
  rules: TradeRules,
  { general, backtest }: Settings,
): Trade | SkipReason {
  const signal = candles[signalIndex]!
  const next = candles[signalIndex + 1]
  if (!next || signalIndex + 1 > last) return 'noCandle'
  const isNextTraded = previousTradingDay(next.date) === signal.date && next.volume > 0
  if (!rules.entersAtClose && !isNextTraded) return 'suspended'

  const entryIndex = rules.entersAtClose ? signalIndex : signalIndex + 1
  const first = candles[entryIndex]!
  const price = rules.entersAtClose ? first.close : first.open
  const entryLimits = getPriceLimits(first, candles[entryIndex - 1]!.close)
  if (entryLimits.upper.lte(price)) return 'upperLimit'
  const gapPercent = new Decimal(price).div(signal.close).minus(1).times(100)
  if (gapPercent.gt(rules.maxGapPercent)) return 'gapUp'

  const entry = executeBuy(price, entryLimits, general.slippageTicks)
  const budget = Math.min(
    backtest.capitalPerStockMillion * 1_000_000,
    indicators.averageValue! * MAX_SHARE_OF_DAILY_VALUE,
  )
  const shares = getAffordableShares(entry.fill, budget, general.buyFeePercent)
  if (shares === 0) return 'tooExpensive'

  const plan: ExitPlan = {
    ...getLevels(rules, entry.fill, indicators),
    maxHoldingDays: rules.maxHoldingDays,
    isStopMissed: false,
  }

  // Bought at the close, a position only takes up time and capital from the next day on.
  const marks: Position['marks'] = []
  for (let index = signalIndex + 1; ; index++) {
    const candle = candles[index]!
    const day = 1 + countTradingDays(first.date, candle.date)
    const limits = getPriceLimits(candle, candles[index - 1]!.close)
    const isLocked = limits.lower.gte(candle.high)
    const found = candle.volume === 0 || isLocked ? null : findExit(candle, day, plan)
    plan.isStopMissed ||= isLocked && candle.low <= (plan.stop ?? 0)

    const exit = executeSell(found?.price ?? candle.close, limits, general.slippageTicks)
    const dividend = sumDividends(corporateActions, first.date, candle.date)
    const settlement = settle(entry, exit, shares, dividend, general)
    marks.push({ date: candle.date, profit: settlement.netProfit })

    if (found || index === last) {
      return {
        ...settlement,
        code,
        signalDate: signal.date,
        entryDate: first.date,
        exitDate: candle.date,
        entryPrice: entry.fill.toNumber(),
        exitPrice: exit.fill.toNumber(),
        stop: plan.stop,
        target: plan.target,
        shares,
        days: day,
        exitReason: found?.reason ?? 'open',
        marks,
      }
    }
  }
}

export function backtestStock(
  strategy: StrategyName,
  data: MarketData,
  settings: Settings,
  { from, to }: Period,
  conditions: MarketConditions,
): StockBacktest {
  const candles = getClosedCandles(data)
  const indicators = computeStrategyIndicators(strategy, candles, settings)
  const rules = getTradeRules(strategy, settings)
  const start = Math.max(
    candles.filter(({ date }) => date < from).length,
    getMinimumCandles(strategy, settings) - 1,
  )
  const last = candles.filter(({ date }) => date <= to).length - 1
  const trades: Trade[] = []
  const skipped: SkippedSignal[] = []

  for (let index = start; index <= last; index++) {
    const criteria = evaluateCriteria(strategy, candles, indicators, index, settings, conditions)
    if (!criteria || !isMet(criteria)) continue

    const result = simulateTrade(data, candles, index, last, indicators[index]!, rules, settings)
    if (typeof result === 'string') {
      skipped.push({ code: data.code, signalDate: candles[index]!.date, reason: result })
      continue
    }
    trades.push(result)
    if (result.exitReason === 'open') break
    // The exit day is evaluated again: its close can already carry the next signal.
    index += result.marks.length - 1
  }

  return {
    testedDates: candles.slice(start, last + 1).map(({ date }) => date),
    trades,
    skipped,
    buyAndHold: simulateBuyAndHold(data, candles, start + 1, last, settings),
  }
}
