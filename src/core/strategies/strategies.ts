import { Decimal } from 'decimal.js'

import type { Candle, MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { StrategyName } from '../../schemas/strategy'
import { computeIndicators, type IndicatorRow } from '../indicators/indicators'
import {
  getTradingTimes,
  nextTradingDay,
  previousTradingDay,
  toJakartaDate,
} from '../market/calendar'
import type { MarketCondition, MarketConditions } from '../market/condition'
import { getDataStatus, isStale } from '../market/dataStatus'
import { roundToTick } from '../market/priceRules'
import { bpjs } from './bpjs'
import { bsjp } from './bsjp'
import type { Criteria, Strategy, TradeRules } from './strategy'
import { swing } from './swing'

const RUPIAH_PER_BILLION = 1_000_000_000

const strategies: Record<StrategyName, Strategy> = { swing, bpjs, bsjp }

export interface EvaluatedSignal {
  strategy: StrategyName
  status: 'met' | 'watch' | 'unmet'
  candle: Candle
  indicators: IndicatorRow
  previousRsi: number | null
  marketCondition: MarketCondition
  criteria: Criteria
  marketTime: string
  worstOpeningGap: number
}

export type Signal = { status: 'stale' | 'insufficient' | 'closed' | 'delayed' } | EvaluatedSignal

export interface TradingPlan {
  entryDate: string
  isEntryPassed: boolean
  entry: number
  highestEntry: number | null
  stop: number | null
  target: number | null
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

// The index has no final close yet when a strategy buys at the close, so the day before counts.
function getCondition(conditions: MarketConditions, date: string, { entersAtClose }: TradeRules) {
  return conditions.get(entersAtClose ? previousTradingDay(date) : date)?.condition ?? 'unknown'
}

// The part of the day in which BSJP gives signals: today's, or the next one once that is over.
export function getBsjpWindow({ bsjp }: Settings, now: number) {
  const windowOn = (date: string) => {
    const end = getTradingTimes(date)?.afternoon.end
    return end === undefined ? null : { start: end - bsjp.minutesBeforeClose * 60_000, end }
  }
  const today = toJakartaDate(now)
  const current = windowOn(today)
  return current && now < current.end ? current : windowOn(nextTradingDay(today))!
}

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
  const criteria = strategies[strategy].evaluate(
    candle,
    current,
    indicators[index - 1],
    settings,
    candles[index - 1],
  )
  const condition = getCondition(conditions, candle.date, getTradeRules(strategy, settings))
  return (
    criteria && {
      ...criteria,
      liquidity: current.averageValue >= minAverageValueBillion * RUPIAH_PER_BILLION,
      ...(rejectBearishMarket && { market: ['bullish', 'sideways'].includes(condition) }),
    }
  )
}

// Every day that met all rules, even where a backtest would still hold an earlier purchase.
export const getSignalDates = (
  strategy: StrategyName,
  candles: Candle[],
  indicators: IndicatorRow[],
  settings: Settings,
  conditions: MarketConditions,
): string[] =>
  candles.flatMap(({ date }, index) => {
    const criteria = evaluateCriteria(strategy, candles, indicators, index, settings, conditions)
    return criteria && isMet(criteria) ? [date] : []
  })

export function getLevels({ levels }: TradeRules, entry: Decimal, indicators: IndicatorRow) {
  if (!levels) return { stop: null, target: null, targetFromDay: 1 }
  const stop = roundToTick(levels.getStop(entry, indicators), 'down')
  const target = roundToTick(levels.getTarget(entry, stop), 'up')
  return {
    stop: stop.toNumber(),
    target: target.toNumber(),
    targetFromDay: levels.targetFromDay,
  }
}

// The real entry price is still unknown, so the last price stands in for it.
export function getTradingPlan(
  { strategy, candle, indicators }: EvaluatedSignal,
  settings: Settings,
  now: number,
): TradingPlan {
  const rules = getTradeRules(strategy, settings)
  const { entersAtClose, maxGapPercent, maxHoldingDays } = rules
  const close = new Decimal(candle.close)
  const entryDate = entersAtClose ? candle.date : nextTradingDay(candle.date)
  const { morning, afternoon } = getTradingTimes(entryDate)!
  return {
    entryDate,
    isEntryPassed: now >= (entersAtClose ? afternoon.end : morning.start),
    entry: candle.close,
    highestEntry: Number.isFinite(maxGapPercent)
      ? roundToTick(close.times(100 + maxGapPercent).div(100), 'down').toNumber()
      : null,
    ...getLevels(rules, close, indicators),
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
  const rules = getTradeRules(strategy, settings)
  if (rules.entersAtClose && now < getBsjpWindow(settings, now).start) return { status: 'closed' }
  if (isStale(data, now)) return { status: 'stale' }
  if (
    rules.entersAtClose &&
    getDataStatus(data, now, settings.general.maxDelayMinutes) !== 'provisional'
  ) {
    return { status: 'delayed' }
  }

  const skipsLastCandle = data.isLastCandleProvisional && !rules.entersAtClose
  const index = data.candles.length - (skipsLastCandle ? 2 : 1)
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
    marketCondition: getCondition(conditions, candle.date, rules),
    criteria,
    marketTime: data.marketTime,
    worstOpeningGap: Math.min(...indicators.map(({ openingGap }) => openingGap ?? 0)),
  }
}

export const computeStrategyIndicators = (
  strategy: StrategyName,
  candles: Candle[],
  settings: Settings,
) => computeIndicators(candles, getIndicatorPeriods(strategy, settings))
