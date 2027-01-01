import type { Decimal } from 'decimal.js'

import type { Candle } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { IndicatorPeriods, IndicatorRow } from '../indicators/indicators'

export type CriterionName =
  | 'closeAboveEmaFast'
  | 'closeAboveEmaSlow'
  | 'emaFastAboveEmaSlow'
  | 'rsiCrossover'
  | 'closeNearHigh'
  | 'volumeAboveAverage'
  | 'belowUpperLimit'
  | 'liquidity'
  | 'market'

export type Criteria = Partial<Record<CriterionName, boolean>>

export interface TradeRules {
  // Buys at the close of the signal day, so the signal comes from a candle that is not final yet.
  entersAtClose: boolean
  // Null when the position is only sold by time.
  levels: {
    getStop(entry: Decimal, indicators: IndicatorRow): Decimal
    getTarget(entry: Decimal, stop: Decimal): Decimal
    targetFromDay: number
  } | null
  maxHoldingDays: number
  maxGapPercent: number
}

export interface Strategy {
  getIndicatorPeriods(settings: Settings): IndicatorPeriods
  getRulePeriods(settings: Settings): number[]
  evaluate(
    candle: Candle,
    current: IndicatorRow,
    previous: IndicatorRow | undefined,
    settings: Settings,
    previousCandle: Candle | undefined,
  ): Criteria | null
  isWaiting(criteria: Criteria, current: IndicatorRow, settings: Settings): boolean
  getTradeRules(settings: Settings): TradeRules
}
