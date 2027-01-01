import type { MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { StrategyName } from '../../schemas/strategy'
import type { MarketCondition, MarketConditions } from '../market/condition'
import {
  computeStrategyIndicators,
  getSignal,
  type EvaluatedSignal,
} from '../strategies/strategies'

export type ScreenerStatus = EvaluatedSignal['status'] | 'insufficient' | 'unavailable'

type ScoreKey = keyof Settings['ranking']

export interface ScorePart {
  key: ScoreKey
  points: number
  maximum: number
}

export interface ScreenerRow {
  code: string
  data: MarketData | null
  status: ScreenerStatus
  signal: EvaluatedSignal | null
  score: number | null
  scoreParts: ScorePart[]
}

export type SortKey = 'score' | 'code' | 'priceChange' | 'relativeVolume' | 'averageValue'

// Each part of the score is full at these values.
export const scoreLimits = {
  trendAtrDistance: 3,
  rsiRise: 10,
  relativeVolume: 3,
  averageValue: 100_000_000_000,
}

const conditionShare: Record<MarketCondition, number> = {
  bullish: 1,
  sideways: 0.5,
  bearish: 0,
  unknown: 0,
}

const limitShare = (value: number) => Math.min(Math.max(value, 0), 1)

function rateSignal(signal: EvaluatedSignal): Record<ScoreKey, number> {
  const { candle, indicators, previousRsi, criteria, marketCondition } = signal
  const { atr, rsi, relativeVolume, averageValue } = indicators
  const trendEma = signal.strategy === 'swing' ? indicators.emaSlow : indicators.emaFast
  const rsiRise = rsi === null || previousRsi === null ? 0 : rsi - previousRsi
  const passed = Object.values(criteria)
  return {
    trend: atr ? limitShare((candle.close - trendEma!) / atr / scoreLimits.trendAtrDistance) : 0,
    momentum: limitShare(rsiRise / scoreLimits.rsiRise),
    volume: limitShare((relativeVolume! - 1) / (scoreLimits.relativeVolume - 1)),
    liquidity: limitShare(averageValue! / scoreLimits.averageValue),
    market: conditionShare[marketCondition],
    signal: passed.filter(Boolean).length / passed.length,
  }
}

function getScoreParts(signal: EvaluatedSignal, weights: Settings['ranking']): ScorePart[] {
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0)
  const shares = rateSignal(signal)
  return (Object.keys(weights) as ScoreKey[]).map((key) => {
    const maximum = (100 * weights[key]) / total
    return { key, points: shares[key] * maximum, maximum }
  })
}

export function screenStock(
  strategy: StrategyName,
  code: string,
  data: MarketData | null,
  settings: Settings,
  conditions: MarketConditions,
  now: number,
): ScreenerRow {
  const empty = { code, data, signal: null, score: null, scoreParts: [] }
  if (!data) return { ...empty, status: 'unavailable' }

  const indicators = computeStrategyIndicators(strategy, data.candles, settings)
  const signal = getSignal(strategy, data, indicators, settings, conditions, now)
  if (!('criteria' in signal)) {
    return { ...empty, status: signal.status === 'insufficient' ? 'insufficient' : 'unavailable' }
  }

  const scoreParts = getScoreParts(signal, settings.ranking)
  const score = Math.round(scoreParts.reduce((sum, { points }) => sum + points, 0))
  return { code, data, status: signal.status, signal, score, scoreParts }
}

export function sortRows(rows: ScreenerRow[], key: SortKey): ScreenerRow[] {
  const valueOf = ({ score, signal }: ScreenerRow) => {
    if (key === 'code') return 0
    return (key === 'score' ? score : signal?.indicators[key]) ?? -Infinity
  }
  return [...rows].sort((a, b) => {
    const [first, second] = [valueOf(a), valueOf(b)]
    return first === second ? a.code.localeCompare(b.code) : second - first
  })
}
