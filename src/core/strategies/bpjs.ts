import type { Strategy } from './strategy'

export const bpjs: Strategy = {
  // RSI and ATR are no BPJS rules, they only feed the score.
  getIndicatorPeriods: ({ swing, bpjs }) => ({
    ...swing,
    emaFast: bpjs.emaPeriod,
    volumePeriod: bpjs.volumePeriod,
  }),

  getRulePeriods: ({ bpjs }) => [bpjs.emaPeriod, bpjs.volumePeriod],

  evaluate({ close }, { emaFast, rangePosition, relativeVolume }, _, { bpjs }) {
    if (emaFast === null || relativeVolume === null) return null
    return {
      closeAboveEmaFast: close > emaFast,
      closeNearHigh: rangePosition !== null && rangePosition >= bpjs.minRangePositionPercent / 100,
      volumeAboveAverage: relativeVolume > bpjs.volumeMultiplier,
    }
  },

  isWaiting: ({ closeAboveEmaFast }) => Boolean(closeAboveEmaFast),

  getTradeRules: ({ bpjs }) => ({
    getStop: (entry) => entry.times(100 - bpjs.stopPercent).div(100),
    getTarget: (entry) => entry.times(100 + bpjs.targetPercent).div(100),
    targetFromDay: 1,
    maxHoldingDays: 1,
    maxGapPercent: bpjs.maxGapPercent,
  }),
}
