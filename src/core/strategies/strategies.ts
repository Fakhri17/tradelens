import { Decimal } from 'decimal.js'

import type { Candle, MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { StrategyName } from '../../schemas/strategy'
import { computeIndicators, type IndicatorRow } from '../indicators/indicators'
import { getTradingTimes, nextTradingDay } from '../market/calendar'
import type { MarketCondition, MarketConditions } from '../market/condition'
import { isStale } from '../market/dataStatus'
import { roundToTick } from '../market/priceRules'
import { bpjs } from './bpjs'
import type { Criteria, Strategy, TradeRules } from './strategy'
import { swing } from './swing'

const RUPIAH_PER_BILLION = 1_000_000_000

const strategies: Record<StrategyName, Strategy> = { swing, bpjs }

export interface EvaluatedSignal {
  strategy: StrategyName
  status: 'met' | 'watch' | 'unmet'
  candle: Candle
  indicators: IndicatorRow
  previousRsi: number | null
  marketCondition: MarketCondition
  criteria: Criteria
}

export type Signal = { status: 'stale' | 'insufficient' } | EvaluatedSignal

export interface TradingPlan {
  entryDate: string
  isEntryPassed: boolean
  entry: number
  highestEntry: number | null
  stop: number
  target: number
  targetFromDay: number
  maxHoldingDays: number
}

export const getIndicatorPeriods = (strategy: StrategyName, settings: Settings) =>
  strategies[strategy].getIndicatorPeriods(settings)

export const getTradeRules = (strategy: StrategyName, settings: Settings) =>
  strategies[strategy].getTradeRules(settings)

// Moving averages start from a simple average; after three periods that seed barely matters.
export const getMinimumCandles = (strategy: StrategyName, settings: Settings) =>
  3 * Math.max(...strategies[strategy].getRulePeriods(settings))

export const isMet = (criteria: Criteria) => Object.values(criteria).every(Boolean)

const getCondition = (conditions: MarketConditions, date: string) =>
  conditions.get(date)?.condition ?? 'unknown'

export function evaluateCriteria(
  strategy: StrategyName,
  candles: Candle[],
  indicators: IndicatorRow[],
  index: number,
  settings: Settings,
  conditions: MarketConditions,
): Criteria | null {
  const candle = candles[index]
  const current = indicators[index]
  const isWarmedUp = index + 1 >= getMinimumCandles(strategy, settings)
  if (!candle || !current || current.averageValue === null || !isWarmedUp) return null

  const { minAverageValueBillion, rejectBearishMarket } = settings.general
  const criteria = strategies[strategy].evaluate(candle, current, indicators[index - 1], settings)
  return (
    criteria && {
      ...criteria,
      liquidity: current.averageValue >= minAverageValueBillion * RUPIAH_PER_BILLION,
      ...(rejectBearishMarket && {
        market: ['bullish', 'sideways'].includes(getCondition(conditions, candle.date)),
      }),
    }
  )
}

export function getLevels(rules: TradeRules, entry: Decimal, indicators: IndicatorRow) {
  const stop = roundToTick(rules.getStop(entry, indicators), 'down')
  const target = roundToTick(rules.getTarget(entry, stop), 'up')
  return { stop: stop.toNumber(), target: target.toNumber() }
}

// The real entry is the next open, which is unknown, so the last close stands in for it.
export function getTradingPlan(
  { strategy, candle, indicators }: EvaluatedSignal,
  settings: Settings,
  now: number,
): TradingPlan {
  const rules = getTradeRules(strategy, settings)
  const { maxGapPercent, targetFromDay, maxHoldingDays } = rules
  const close = new Decimal(candle.close)
  const entryDate = nextTradingDay(candle.date)
  return {
    entryDate,
    isEntryPassed: now >= getTradingTimes(entryDate)!.morning.start,
    entry: candle.close,
    highestEntry: Number.isFinite(maxGapPercent)
      ? roundToTick(close.times(100 + maxGapPercent).div(100), 'down').toNumber()
      : null,
    ...getLevels(rules, close, indicators),
    targetFromDay,
    maxHoldingDays,
  }
}

export function getSignal(
  strategy: StrategyName,
  data: MarketData,
  indicators: IndicatorRow[],
  settings: Settings,
  conditions: MarketConditions,
  now: number,
): Signal {
  if (isStale(data, now)) return { status: 'stale' }

  const index = data.candles.length - (data.isLastCandleProvisional ? 2 : 1)
  const candle = data.candles[index]
  const current = indicators[index]
  const criteria = evaluateCriteria(strategy, data.candles, indicators, index, settings, conditions)
  if (!candle || !current || !criteria) return { status: 'insufficient' }

  const isWaiting =
    criteria.liquidity &&
    criteria.market !== false &&
    strategies[strategy].isWaiting(criteria, current, settings)
  return {
    strategy,
    status: isMet(criteria) ? 'met' : isWaiting ? 'watch' : 'unmet',
    candle,
    indicators: current,
    previousRsi: indicators[index - 1]?.rsi ?? null,
    marketCondition: getCondition(conditions, candle.date),
    criteria,
  }
}

export const computeStrategyIndicators = (
  strategy: StrategyName,
  candles: Candle[],
  settings: Settings,
) => computeIndicators(candles, getIndicatorPeriods(strategy, settings))
