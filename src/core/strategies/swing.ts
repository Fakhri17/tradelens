import type { Strategy } from './strategy'

export const swing: Strategy = {
  getIndicatorPeriods: ({ swing }) => swing,

  getRulePeriods: ({ swing: { emaSlow, rsiPeriod, atrPeriod, volumePeriod } }) => [
    emaSlow,
    rsiPeriod,
    atrPeriod,
    volumePeriod,
  ],

  evaluate({ close }, { emaFast, emaSlow, rsi, atr, relativeVolume }, previous, { swing }) {
    const previousRsi = previous?.rsi ?? null
    if (
      emaFast === null ||
      emaSlow === null ||
      rsi === null ||
      previousRsi === null ||
      atr === null ||
      relativeVolume === null
    ) {
      return null
    }
    return {
      closeAboveEmaSlow: close > emaSlow,
      emaFastAboveEmaSlow: emaFast > emaSlow,
      rsiCrossover: previousRsi <= swing.rsiLevel && rsi > swing.rsiLevel,
      volumeAboveAverage: relativeVolume > swing.volumeMultiplier,
    }
  },

  // RSI has to be below the level now to be able to cross it later.
  isWaiting: ({ closeAboveEmaSlow, emaFastAboveEmaSlow }, { rsi }, { swing }) =>
    Boolean(closeAboveEmaSlow && emaFastAboveEmaSlow) && rsi !== null && rsi <= swing.rsiLevel,

  getTradeRules: ({ swing }) => ({
    entersAtClose: false,
    levels: {
      getStop: (entry, { atr }) => entry.minus(atr! * swing.stopAtrMultiplier),
      getTarget: (entry, stop) => entry.plus(entry.minus(stop).times(swing.riskReward)),
      targetFromDay: 2,
    },
    maxHoldingDays: swing.maxHoldingDays,
    maxGapPercent: Infinity,
  }),
}
