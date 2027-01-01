import type { Candle } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { IndicatorPeriods, IndicatorRow } from '../indicators/indicators'
import type { Criteria, Strategy } from './strategy'

type StrongCloseRules = Settings['bpjs'] | Settings['bsjp']

// RSI and ATR are no rules of these strategies, they only feed the score.
export const getStrongClosePeriods = (
  swing: Settings['swing'],
  { emaPeriod, volumePeriod }: StrongCloseRules,
): IndicatorPeriods => ({ ...swing, emaFast: emaPeriod, volumePeriod })

export function evaluateStrongClose(
  { close }: Candle,
  { emaFast, rangePosition, relativeVolume }: IndicatorRow,
  { minRangePositionPercent, volumeMultiplier }: StrongCloseRules,
): Criteria | null {
  if (emaFast === null || relativeVolume === null) return null
  return {
    closeAboveEmaFast: close > emaFast,
    closeNearHigh: rangePosition !== null && rangePosition >= minRangePositionPercent / 100,
    volumeAboveAverage: relativeVolume > volumeMultiplier,
  }
}

export const bpjs: Strategy = {
  getIndicatorPeriods: ({ swing, bpjs }) => getStrongClosePeriods(swing, bpjs),

  getRulePeriods: ({ bpjs }) => [bpjs.emaPeriod, bpjs.volumePeriod],

  evaluate: (candle, current, _, { bpjs }) => evaluateStrongClose(candle, current, bpjs),

  isWaiting: ({ closeAboveEmaFast }) => Boolean(closeAboveEmaFast),

  getTradeRules: ({ bpjs }) => ({
    entersAtClose: false,
    levels: {
      getStop: (entry) => entry.times(100 - bpjs.stopPercent).div(100),
      getTarget: (entry) => entry.times(100 + bpjs.targetPercent).div(100),
      targetFromDay: 1,
    },
    maxHoldingDays: 1,
    maxGapPercent: bpjs.maxGapPercent,
  }),
}
