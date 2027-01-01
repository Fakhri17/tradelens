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
  | 'liquidity'
  | 'market'

export type Criteria = Partial<Record<CriterionName, boolean>>

export interface TradeRules {
  getStop(entry: Decimal, indicators: IndicatorRow): Decimal
  getTarget(entry: Decimal, stop: Decimal): Decimal
  targetFromDay: number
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
  ): Criteria | null
  isWaiting(criteria: Criteria, current: IndicatorRow, settings: Settings): boolean
  getTradeRules(settings: Settings): TradeRules
}
