import type { Candle, MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import { computeIndicators, type IndicatorRow } from '../indicators/indicators'
import { countTradingDays, previousTradingDay } from '../market/calendar'
import { getClosedCandles } from '../market/dataStatus'
import { getPriceLimits, roundToTick } from '../market/priceRules'
import { evaluateSwing, getMinimumCandles, isSwingMet } from '../strategies/swing'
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
  stop: number
  target: number
  shares: number
  exitReason: ExitReason
}

export type SkipReason = 'noCandle' | 'suspended' | 'upperLimit' | 'tooExpensive'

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
  stop: number
  target: number
  maxHoldingDays: number
  isStopMissed: boolean
}

function findExit(candle: Candle, day: number, plan: ExitPlan) {
  const { open, high, low, close } = candle
  const { stop, target, maxHoldingDays, isStopMissed } = plan
  if (isStopMissed) return { reason: 'stop', price: open } as const
  if (day > maxHoldingDays) return { reason: 'time', price: open } as const
  if (day > 1 && open >= target) return { reason: 'target', price: open } as const
  if (low <= stop) return { reason: 'stop', price: Math.min(open, stop) } as const
  if (day > 1 && high >= target) return { reason: 'target', price: target } as const
  if (day === maxHoldingDays) return { reason: 'time', price: close } as const
  return null
}

function simulateTrade(
  { code, corporateActions }: MarketData,
  candles: Candle[],
  signalIndex: number,
  last: number,
  { atr, averageValue }: IndicatorRow,
  { general, swing, backtest }: Settings,
): Trade | SkipReason {
  const signal = candles[signalIndex]!
  const entryIndex = signalIndex + 1
  const first = candles[entryIndex]
  if (!first || entryIndex > last) return 'noCandle'
  if (previousTradingDay(first.date) !== signal.date || first.volume === 0) return 'suspended'

  const entryLimits = getPriceLimits(first, signal.close)
  if (entryLimits.upper.lte(first.open)) return 'upperLimit'

  const entry = executeBuy(first.open, entryLimits, general.slippageTicks)
  const budget = Math.min(
    backtest.capitalPerStockMillion * 1_000_000,
    averageValue! * MAX_SHARE_OF_DAILY_VALUE,
  )
  const shares = getAffordableShares(entry.fill, budget, general.buyFeePercent)
  if (shares === 0) return 'tooExpensive'

  const stop = roundToTick(entry.fill.minus(atr! * swing.stopAtrMultiplier), 'down')
  const target = roundToTick(entry.fill.plus(entry.fill.minus(stop).times(swing.riskReward)), 'up')
  const plan: ExitPlan = {
    stop: stop.toNumber(),
    target: target.toNumber(),
    maxHoldingDays: swing.maxHoldingDays,
    isStopMissed: false,
  }

  const marks: Position['marks'] = []
  for (let index = entryIndex; ; index++) {
    const candle = candles[index]!
    const day = 1 + countTradingDays(first.date, candle.date)
    const limits = getPriceLimits(candle, candles[index - 1]!.close)
    const isLocked = limits.lower.gte(candle.high)
    const found = candle.volume === 0 || isLocked ? null : findExit(candle, day, plan)
    plan.isStopMissed ||= isLocked && candle.low <= plan.stop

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
  data: MarketData,
  settings: Settings,
  { from, to }: Period,
): StockBacktest {
  const candles = getClosedCandles(data)
  const indicators = computeIndicators(candles, settings.swing)
  const start = Math.max(
    candles.filter(({ date }) => date < from).length,
    getMinimumCandles(settings.swing) - 1,
  )
  const last = candles.filter(({ date }) => date <= to).length - 1
  const trades: Trade[] = []
  const skipped: SkippedSignal[] = []

  for (let index = start; index <= last; index++) {
    const criteria = evaluateSwing(candles, indicators, index, settings)
    if (!criteria || !isSwingMet(criteria)) continue

    const result = simulateTrade(data, candles, index, last, indicators[index]!, settings)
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
