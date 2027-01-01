import { Decimal } from 'decimal.js'

import type { Candle, MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { IndicatorRow } from '../indicators/indicators'
import { getTradingTimes, nextTradingDay } from '../market/calendar'
import type { MarketCondition, MarketConditions } from '../market/condition'
import { isStale } from '../market/dataStatus'
import { roundToTick } from '../market/priceRules'

const RUPIAH_PER_BILLION = 1_000_000_000

export interface SwingCriteria {
  closeAboveEmaSlow: boolean
  emaFastAboveEmaSlow: boolean
  rsiCrossover: boolean
  volumeAboveAverage: boolean
  liquidity: boolean
  market?: boolean
}

export interface EvaluatedSignal {
  status: 'met' | 'unmet'
  candle: Candle
  indicators: IndicatorRow
  previousRsi: number
  marketCondition: MarketCondition
  criteria: SwingCriteria
}

export type SwingSignal = { status: 'stale' | 'insufficient' } | EvaluatedSignal

export interface TradingPlan {
  entryDate: string
  isEntryPassed: boolean
  entry: number
  stop: number
  target: number
}

// Moving averages start from a simple average; after three periods that seed barely matters.
export function getMinimumCandles({
  emaSlow,
  rsiPeriod,
  atrPeriod,
  volumePeriod,
}: Settings['swing']): number {
  return 3 * Math.max(emaSlow, rsiPeriod, atrPeriod, volumePeriod)
}

const getCondition = (conditions: MarketConditions, date: string) =>
  conditions.get(date)?.condition ?? 'unknown'

export const isSwingMet = (criteria: SwingCriteria) => Object.values(criteria).every(Boolean)

export function evaluateSwing(
  candles: Candle[],
  indicators: IndicatorRow[],
  index: number,
  { general, swing }: Settings,
  conditions: MarketConditions,
): SwingCriteria | null {
  const candle = candles[index]
  const current = indicators[index]
  const previousRsi = indicators[index - 1]?.rsi ?? null
  if (!candle || !current || index + 1 < getMinimumCandles(swing)) return null

  const { emaFast, emaSlow, rsi, atr, relativeVolume, averageValue } = current
  if (
    emaFast === null ||
    emaSlow === null ||
    rsi === null ||
    previousRsi === null ||
    atr === null ||
    relativeVolume === null ||
    averageValue === null
  ) {
    return null
  }

  return {
    closeAboveEmaSlow: candle.close > emaSlow,
    emaFastAboveEmaSlow: emaFast > emaSlow,
    rsiCrossover: previousRsi <= swing.rsiLevel && rsi > swing.rsiLevel,
    volumeAboveAverage: relativeVolume > swing.volumeMultiplier,
    liquidity: averageValue >= general.minAverageValueBillion * RUPIAH_PER_BILLION,
    ...(general.rejectBearishMarket && {
      market: ['bullish', 'sideways'].includes(getCondition(conditions, candle.date)),
    }),
  }
}

export function getSwingLevels(
  entry: Decimal,
  atr: number,
  { stopAtrMultiplier, riskReward }: Settings['swing'],
) {
  const stop = roundToTick(entry.minus(atr * stopAtrMultiplier), 'down')
  const target = roundToTick(entry.plus(entry.minus(stop).times(riskReward)), 'up')
  return { stop: stop.toNumber(), target: target.toNumber() }
}

// The real entry is the next open, which is unknown, so the last close stands in for it.
export function getTradingPlan(
  { candle, indicators }: EvaluatedSignal,
  { swing }: Settings,
  now: number,
): TradingPlan {
  const entryDate = nextTradingDay(candle.date)
  return {
    entryDate,
    isEntryPassed: now >= getTradingTimes(entryDate)!.morning.start,
    entry: candle.close,
    ...getSwingLevels(new Decimal(candle.close), indicators.atr!, swing),
  }
}

export function getSwingSignal(
  data: MarketData,
  indicators: IndicatorRow[],
  settings: Settings,
  conditions: MarketConditions,
  now: number,
): SwingSignal {
  if (isStale(data, now)) return { status: 'stale' }

  const index = data.candles.length - (data.isLastCandleProvisional ? 2 : 1)
  const candle = data.candles[index]
  const current = indicators[index]
  const previousRsi = indicators[index - 1]?.rsi ?? null
  const criteria = evaluateSwing(data.candles, indicators, index, settings, conditions)
  if (!candle || !current || previousRsi === null || !criteria) return { status: 'insufficient' }

  const status = isSwingMet(criteria) ? 'met' : 'unmet'
  const marketCondition = getCondition(conditions, candle.date)
  return { status, candle, indicators: current, previousRsi, marketCondition, criteria }
}
