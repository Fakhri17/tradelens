import { describe, expect, it } from 'vitest'

import { countTradingDays } from '@/core/market/calendar'
import { getPriceLimits, roundToTick, shiftByTicks } from '@/core/market/priceRules'

const limits = (date: string, previousClose: number, high = previousClose, low = high) => {
  const candle = { date, open: high, high, low, close: low, adjClose: null, volume: 1 }
  const { upper, lower } = getPriceLimits(candle, previousClose)
  return [lower.toNumber(), upper.toNumber()]
}

describe('price ticks', () => {
  it.each([
    [199.5, 199, 200],
    [201, 200, 202],
    [1043.2, 1040, 1045],
    [1998, 1995, 2000],
    [4991, 4990, 5000],
    [9990, 9975, 10_000],
    [1045, 1045, 1045],
  ])('rounds %d down to %d and up to %d', (price, down, up) => {
    expect(roundToTick(price, 'down').toNumber()).toBe(down)
    expect(roundToTick(price, 'up').toNumber()).toBe(up)
  })

  it.each([
    [1040, 1, 1035, 1045],
    [5000, 1, 4990, 5025],
    [200, 2, 198, 204],
    [498, 2, 494, 505],
    [1040, 0, 1040, 1040],
  ])('moves %d by %d ticks to %d or %d', (price, ticks, down, up) => {
    expect(shiftByTicks(price, ticks, 'down').toNumber()).toBe(down)
    expect(shiftByTicks(price, ticks, 'up').toNumber()).toBe(up)
  })
})

describe('auto rejection limits', () => {
  it.each([
    ['before 8 April 2025', '2025-04-07', 1000, [750, 1250]],
    ['at 15% down', '2026-10-16', 1290, [1100, 1610]],
    ['at 7% down', '2026-10-19', 1100, [1025, 1375]],
    ['at the lowest price of Rp50', '2026-05-18', 50, [50, 67]],
    ['below Rp50 since 28 September 2026', '2026-09-28', 50, [43, 67]],
    ['in rupiah for very low prices', '2026-11-02', 8, [7, 9]],
    ['after the last rule expired', '2028-01-03', 1000, [930, 1250]],
  ])('applies the rule %s', (_, date, previousClose, expected) => {
    expect(limits(date, previousClose)).toEqual(expected)
  })

  it('never contradicts a price that really traded', () => {
    expect(limits('2026-10-19', 1000, 1400, 800)).toEqual([800, 1400])
  })

  it('sets no limits for dates without a rule', () => {
    expect(limits('2020-01-02', 1000)).toEqual([0, Infinity])
  })
})

it('counts trading days across a weekend and holidays', () => {
  expect(countTradingDays('2026-11-13', '2026-11-13')).toBe(0)
  expect(countTradingDays('2026-11-13', '2026-11-16')).toBe(1)
  expect(countTradingDays('2026-12-23', '2027-01-04')).toBe(4)
})
