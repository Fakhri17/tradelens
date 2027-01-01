import type { MarketData } from '../../schemas/market'
import { ema } from '../indicators/indicators'
import { getClosedCandles } from './dataStatus'

export const conditionPeriods = { emaFast: 20, emaSlow: 50, change: 20 }

export type MarketCondition = 'bullish' | 'sideways' | 'bearish' | 'unknown'

export interface MarketConditionRow {
  close: number
  emaFast: number
  emaSlow: number
  change: number
  condition: MarketCondition
}

// Keyed by date. A date without a row is unknown: no data yet, or too little history before it.
export type MarketConditions = ReadonlyMap<string, MarketConditionRow>

function classify(close: number, emaFast: number, emaSlow: number, change: number) {
  if (close > emaSlow && emaFast > emaSlow && change > 0) return 'bullish'
  if (close < emaSlow && emaFast < emaSlow && change < 0) return 'bearish'
  return 'sideways'
}

export function getMarketConditions(index: MarketData | null): MarketConditions {
  const candles = index ? getClosedCandles(index) : []
  const closes = candles.map(({ close }) => close)
  const fast = ema(closes, conditionPeriods.emaFast)
  const slow = ema(closes, conditionPeriods.emaSlow)

  return new Map(
    candles.flatMap(({ date, close }, position) => {
      const emaFast = fast[position] ?? null
      const emaSlow = slow[position] ?? null
      const earlierClose = closes[position - conditionPeriods.change]
      const isWarmingUp = position + 1 < 3 * conditionPeriods.emaSlow
      if (isWarmingUp || emaFast === null || emaSlow === null || !earlierClose) return []

      const change = close / earlierClose - 1
      const condition = classify(close, emaFast, emaSlow, change)
      return [[date, { close, emaFast, emaSlow, change, condition }] as const]
    }),
  )
}
