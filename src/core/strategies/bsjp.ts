import { getPriceLimits } from '../market/priceRules'
import { evaluateStrongClose, getStrongClosePeriods } from './bpjs'
import type { Strategy } from './strategy'

export const bsjp: Strategy = {
  getIndicatorPeriods: ({ swing, bsjp }) => getStrongClosePeriods(swing, bsjp),

  getRulePeriods: ({ bsjp }) => [bsjp.emaPeriod, bsjp.volumePeriod],

  evaluate(candle, current, _, { bsjp }, previousCandle) {
    const criteria = evaluateStrongClose(candle, current, bsjp)
    if (!criteria || !previousCandle) return null
    const { upper } = getPriceLimits(candle, previousCandle.close)
    return { ...criteria, ...(bsjp.rejectUpperLimit && { belowUpperLimit: upper.gt(candle.high) }) }
  },

  // A price that touched the upper limit stays rejected for the rest of the day.
  isWaiting: ({ closeAboveEmaFast, belowUpperLimit }) =>
    Boolean(closeAboveEmaFast) && belowUpperLimit !== false,

  getTradeRules: () => ({
    entersAtClose: true,
    levels: null,
    maxHoldingDays: 1,
    maxGapPercent: Infinity,
  }),
}
