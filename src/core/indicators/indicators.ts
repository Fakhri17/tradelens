import type { Candle } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'

type Series = (number | null)[]

export type IndicatorPeriods = Pick<
  Settings['swing'],
  'emaFast' | 'emaSlow' | 'rsiPeriod' | 'atrPeriod' | 'volumePeriod'
>

export interface IndicatorRow {
  emaFast: number | null
  emaSlow: number | null
  rsi: number | null
  atr: number | null
  relativeVolume: number | null
  averageValue: number | null
  priceChange: number | null
  openingGap: number | null
  rangePosition: number | null
}

export function sma(values: number[], period: number): Series {
  let sum = 0
  return values.map((value, index) => {
    sum += value - (values[index - period] ?? 0)
    return index >= period - 1 ? sum / period : null
  })
}

function smooth(values: number[], period: number, weight: number): Series {
  let total = 0
  let average = 0
  return values.map((value, index) => {
    if (index < period) {
      total += value
      average = total / period
      return index === period - 1 ? average : null
    }
    average += (value - average) * weight
    return average
  })
}

export const ema = (values: number[], period: number) => smooth(values, period, 2 / (period + 1))

const wilder = (values: number[], period: number) => smooth(values, period, 1 / period)

export function rsi(closes: number[], period: number): Series {
  const changes = closes.slice(1).map((close, index) => close - closes[index]!)
  const losses = wilder(
    changes.map((change) => Math.max(-change, 0)),
    period,
  )
  const gains = wilder(
    changes.map((change) => Math.max(change, 0)),
    period,
  )
  const values = gains.map((gain, index) => {
    const loss = losses[index] ?? null
    if (gain === null || loss === null) return null
    return gain + loss === 0 ? 50 : (100 * gain) / (gain + loss)
  })
  return closes.map((_, index) => values[index - 1] ?? null)
}

export function atr(candles: Candle[], period: number): Series {
  const trueRanges = candles.map(({ high, low }, index) => {
    const previousClose = candles[index - 1]?.close ?? low
    return Math.max(high, previousClose) - Math.min(low, previousClose)
  })
  return wilder(trueRanges, period)
}

export function computeIndicators(candles: Candle[], settings: IndicatorPeriods): IndicatorRow[] {
  const closes = candles.map(({ close }) => close)
  const emaFast = ema(closes, settings.emaFast)
  const emaSlow = ema(closes, settings.emaSlow)
  const rsiValues = rsi(closes, settings.rsiPeriod)
  const atrValues = atr(candles, settings.atrPeriod)
  const averageVolume = sma(
    candles.map(({ volume }) => volume),
    settings.volumePeriod,
  )
  const averageValue = sma(
    candles.map(({ close, volume }) => close * volume),
    settings.volumePeriod,
  )

  return candles.map(({ open, high, low, close, volume }, index) => {
    const previousClose = candles[index - 1]?.close
    const previousAverageVolume = averageVolume[index - 1]
    return {
      emaFast: emaFast[index] ?? null,
      emaSlow: emaSlow[index] ?? null,
      rsi: rsiValues[index] ?? null,
      atr: atrValues[index] ?? null,
      relativeVolume: previousAverageVolume ? volume / previousAverageVolume : null,
      averageValue: averageValue[index] ?? null,
      priceChange: previousClose ? close / previousClose - 1 : null,
      openingGap: previousClose ? open / previousClose - 1 : null,
      rangePosition: high === low ? null : (close - low) / (high - low),
    }
  })
}
