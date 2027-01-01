import type { MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import { computeIndicators } from '../indicators/indicators'
import type { MarketCondition, MarketConditions } from '../market/condition'
import { getSwingSignal, type EvaluatedSignal } from '../strategies/swing'

export type ScreenerStatus = 'met' | 'watch' | 'unmet' | 'insufficient' | 'unavailable'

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
  const { emaSlow, atr, rsi, relativeVolume, averageValue } = indicators
  const passed = Object.values(criteria)
  return {
    trend: atr ? limitShare((candle.close - emaSlow!) / atr / scoreLimits.trendAtrDistance) : 0,
    momentum: limitShare((rsi! - previousRsi) / scoreLimits.rsiRise),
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

// Everything except the timing passes, and RSI is still low enough to cross the level later.
function isWaitingForSignal({ criteria, indicators }: EvaluatedSignal, { swing }: Settings) {
  return (
    criteria.closeAboveEmaSlow &&
    criteria.emaFastAboveEmaSlow &&
    criteria.liquidity &&
    criteria.market !== false &&
    indicators.rsi! <= swing.rsiLevel
  )
}

export function screenSwing(
  code: string,
  data: MarketData | null,
  settings: Settings,
  conditions: MarketConditions,
  now: number,
): ScreenerRow {
  const empty = { code, data, signal: null, score: null, scoreParts: [] }
  if (!data) return { ...empty, status: 'unavailable' }

  const indicators = computeIndicators(data.candles, settings.swing)
  const signal = getSwingSignal(data, indicators, settings, conditions, now)
  if (!('criteria' in signal)) {
    return { ...empty, status: signal.status === 'stale' ? 'unavailable' : 'insufficient' }
  }

  const scoreParts = getScoreParts(signal, settings.ranking)
  const score = Math.round(scoreParts.reduce((sum, { points }) => sum + points, 0))
  const isWaiting = signal.status === 'unmet' && isWaitingForSignal(signal, settings)
  return { code, data, status: isWaiting ? 'watch' : signal.status, signal, score, scoreParts }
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
