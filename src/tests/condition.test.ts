import { describe, expect, it } from 'vitest'

import { getMarketConditions } from '@/core/market/condition'
import type { MarketData } from '@/schemas/market'

const WARM_UP = 150
const dateAt = (index: number) => new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10)

function indexData(closes: number[], overrides: Partial<MarketData> = {}): MarketData {
  return {
    code: 'COMPOSITE',
    name: 'IDX COMPOSITE',
    source: 'Test',
    marketTime: '2026-12-30T09:14:00.000Z',
    fetchedAt: '2026-12-31T01:00:00.000Z',
    isLastCandleProvisional: false,
    skippedCandles: 0,
    candles: closes.map((close, index) => ({
      date: dateAt(index),
      open: close,
      high: close,
      low: close,
      close,
      adjClose: close,
      volume: 1,
    })),
    corporateActions: [],
    ...overrides,
  }
}

const moving = (step: number, count = WARM_UP) =>
  Array.from({ length: count }, (_, index) => 7000 + step * index)

const lastCondition = (closes: number[]) =>
  getMarketConditions(indexData(closes)).get(dateAt(closes.length - 1))

describe('getMarketConditions', () => {
  it('follows a steady rise, fall, or standstill', () => {
    expect(lastCondition(moving(10))?.condition).toBe('bullish')
    expect(lastCondition(moving(-10))?.condition).toBe('bearish')
    expect(lastCondition(moving(0))?.condition).toBe('sideways')
  })

  it('is sideways when the three signs disagree', () => {
    const fallsToday = [...moving(10), 7000]
    expect(lastCondition(fallsToday)?.condition).toBe('sideways')
  })

  it('compares the close with 20 trading days earlier', () => {
    const closes = moving(10)
    expect(lastCondition(closes)?.change).toBeCloseTo(closes.at(-1)! / closes.at(-21)! - 1, 12)
  })

  it('leaves dates during the warm-up and the unfinished candle unknown', () => {
    const open = getMarketConditions(
      indexData(moving(10, WARM_UP + 1), { isLastCandleProvisional: true }),
    )
    expect([...open.keys()]).toEqual([dateAt(WARM_UP - 1)])
    expect(getMarketConditions(null).size).toBe(0)
  })
})
