import type { Candle, MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { IndicatorRow } from '../indicators/indicators'
import { isStale } from '../market/dataStatus'

const RUPIAH_PER_BILLION = 1_000_000_000

export interface SwingCriteria {
  closeAboveEmaSlow: boolean
  emaFastAboveEmaSlow: boolean
  rsiCrossover: boolean
  volumeAboveAverage: boolean
  liquidity: boolean
}

export type SwingSignal =
  | { status: 'stale' | 'insufficient' }
  | {
      status: 'met' | 'unmet'
      candle: Candle
      indicators: IndicatorRow
      previousRsi: number
      criteria: SwingCriteria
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

export const isSwingMet = (criteria: SwingCriteria) => Object.values(criteria).every(Boolean)

export function evaluateSwing(
  candles: Candle[],
  indicators: IndicatorRow[],
  index: number,
  { general, swing }: Settings,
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
  }
}

export function getSwingSignal(
  data: MarketData,
  indicators: IndicatorRow[],
  settings: Settings,
  now: number,
): SwingSignal {
  if (isStale(data, now)) return { status: 'stale' }

  const index = data.candles.length - (data.isLastCandleProvisional ? 2 : 1)
  const candle = data.candles[index]
  const current = indicators[index]
  const previousRsi = indicators[index - 1]?.rsi ?? null
  const criteria = evaluateSwing(data.candles, indicators, index, settings)
  if (!candle || !current || previousRsi === null || !criteria) return { status: 'insufficient' }

  const status = isSwingMet(criteria) ? 'met' : 'unmet'
  return { status, candle, indicators: current, previousRsi, criteria }
}
