import { describe, expect, it } from 'vitest'

import {
  getPastOutcome,
  getPhases,
  getPhaseStarts,
  OUTCOME_DAYS,
  summarizeFlow,
} from '@/core/flow/moneyFlow'
import type { Candle } from '@/schemas/market'

const candle = (
  index: number,
  [open, high, low, close]: [number, number, number, number],
  volume = 1000,
): Candle => ({
  date: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
  open,
  high,
  low,
  close,
  adjClose: close,
  volume,
})

const repeat = (count: number, prices: [number, number, number, number]) =>
  Array.from({ length: count }, (_, index) => candle(index, prices))

describe('summarizeFlow', () => {
  it.each([
    ['at the high', [100, 110, 100, 110], 1, 'strongIn'],
    ['at the low', [110, 110, 100, 100], -1, 'strongOut'],
    ['in the middle', [100, 110, 100, 105], 0, 'neutral'],
  ] as const)('reads a period that always closes %s', (_, prices, strength, level) => {
    expect(summarizeFlow(repeat(6, [...prices]), 5)).toMatchObject({ strength, level })
  })

  it('counts a day locked at the upper limit as buying', () => {
    const locked = [100, 120, 144].map((price, index) =>
      candle(index, [price, price, price, price]),
    )
    expect(summarizeFlow(locked, 2)).toMatchObject({ strength: 1, phase: 'backedRise' })
  })

  it('weighs days by volume, for the strength and the average price', () => {
    const candles = [
      candle(0, [100, 100, 100, 100]),
      candle(1, [100, 110, 100, 110], 3000),
      candle(2, [110, 110, 100, 100], 1000),
    ]
    const flow = summarizeFlow(candles, 2)!
    expect(flow.strength).toBeCloseTo(0.5)
    expect(flow.averagePrice).toBeCloseTo((3 * (320 / 3) + 310 / 3) / 4)
    expect(flow.cumulativeFlow).toEqual([0, 3000, 2000])
  })

  it('separates buying and selling that the price does not show', () => {
    const flat = (close: number) => [
      candle(0, [105, 105, 105, 105]),
      ...repeat(5, [105, 110, 100, close]),
    ]
    expect(summarizeFlow(flat(106), 5)?.phase).toBe('quietBuying')
    expect(summarizeFlow(flat(104), 5)?.phase).toBe('quietSelling')
  })

  it('needs a full period with trades', () => {
    expect(summarizeFlow(repeat(5, [100, 110, 100, 110]), 5)).toBeNull()
    expect(
      summarizeFlow(
        repeat(6, [100, 100, 100, 100]).map((day) => ({ ...day, volume: 0 })),
        5,
      ),
    ).toBeNull()
  })
})

describe('getPastOutcome', () => {
  it('counts a phase again only after it was gone for a while', () => {
    const gone = Array<'unclear'>(OUTCOME_DAYS).fill('unclear')
    const phases = [null, 'quietBuying', 'unclear', 'quietBuying', ...gone, 'quietBuying'] as const
    expect(getPhaseStarts([...phases], 'quietBuying')).toEqual([1, phases.length - 1])
  })

  it('buys at the next open and leaves out days whose result is still unknown', () => {
    const quiet = repeat(30, [100, 110, 90, 100])
    const rising = Array.from({ length: 30 }, (_, index) =>
      candle(30 + index, [100 + index, 101 + index, 100 + index, 101 + index]),
    )
    const candles = [...quiet, ...rising]
    const phases = getPhases(candles)
    const start = getPhaseStarts(phases, 'quietBuying')[0]!
    expect(getPastOutcome(candles, 'quietBuying')).toMatchObject({
      count: 1,
      risenCount: 1,
      median: candles[start + OUTCOME_DAYS]!.close / candles[start + 1]!.open - 1,
    })
    expect(getPastOutcome(candles.slice(0, start + OUTCOME_DAYS), 'quietBuying')).toBeNull()
  })
})
