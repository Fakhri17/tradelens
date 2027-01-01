import { describe, expect, it } from 'vitest'

import { atr, computeIndicators, ema, rsi, sma } from '@/core/indicators/indicators'
import type { Candle } from '@/schemas/market'
import { defaultSettings } from '@/schemas/settings'

const round = (values: (number | null)[]) =>
  values.map((value) => (value === null ? null : Number(value.toFixed(2))))

function candle(overrides: Partial<Candle> = {}): Candle {
  return {
    date: '2026-12-30',
    open: 100,
    high: 110,
    low: 90,
    close: 105,
    adjClose: 105,
    volume: 1000,
    ...overrides,
  }
}

describe('moving averages', () => {
  it('averages the latest values only', () => {
    expect(sma([1, 2, 3, 4, 8], 3)).toEqual([null, null, 2, 3, 5])
  })

  it('matches the published StockCharts 10-day EMA example', () => {
    const closes = [
      22.27, 22.19, 22.08, 22.17, 22.18, 22.13, 22.23, 22.43, 22.24, 22.29, 22.15, 22.39, 22.38,
      22.61, 23.36, 24.05,
    ]
    expect(round(ema(closes, 10)).slice(8)).toEqual([
      null,
      22.22,
      22.21,
      22.24,
      22.27,
      22.33,
      22.52,
      22.8,
    ])
  })

  it('has no value when there are fewer candles than the period', () => {
    expect(ema([1, 2], 3)).toEqual([null, null])
    expect(sma([1, 2], 3)).toEqual([null, null])
  })
})

describe('RSI', () => {
  it('matches the published StockCharts 14-day example', () => {
    const closes = [
      44.3389, 44.0902, 44.1497, 43.6124, 44.3278, 44.8264, 45.0955, 45.4245, 45.8433, 46.0826,
      45.8931, 46.0328, 45.614, 46.282, 46.282, 46.0028, 46.0328, 46.4116, 46.2222, 45.6439,
    ]
    const values = round(rsi(closes, 14))
    expect(values.slice(0, 14).every((value) => value === null)).toBe(true)
    expect(values.slice(14)).toEqual([70.53, 66.32, 66.55, 69.41, 66.36, 57.97])
  })

  it.each([
    ['only rises', [1, 2, 3, 4], 100],
    ['only falls', [4, 3, 2, 1], 0],
    ['never moves', [2, 2, 2, 2], 50],
  ])('stays in range when the price %s', (_, closes, expected) => {
    expect(rsi(closes, 3).at(-1)).toBe(expected)
  })
})

it('includes gaps from the previous close in ATR and smooths it', () => {
  const candles = [
    candle({ high: 110, low: 100, close: 105 }),
    candle({ high: 125, low: 120, close: 122 }),
    candle({ high: 123, low: 121, close: 122 }),
  ]
  expect(atr(candles, 2)).toEqual([null, 15, 8.5])
})

describe('computeIndicators', () => {
  const candles = Array.from({ length: 80 }, (_, index) =>
    candle({
      close: 100 + (index % 7),
      volume: 1000 + index * 10,
      open: 100,
      high: 110,
      low: 95,
    }),
  )

  it('compares volume with the candles before it, not with itself', () => {
    const settings = { ...defaultSettings.swing, volumePeriod: 2 }
    const rows = computeIndicators(
      [candle({ volume: 100 }), candle({ volume: 300 }), candle({ volume: 400 })],
      settings,
    )
    expect(rows.map(({ relativeVolume }) => relativeVolume)).toEqual([null, null, 2])
  })

  it('has no relative volume after days without trades', () => {
    const settings = { ...defaultSettings.swing, volumePeriod: 2 }
    const rows = computeIndicators(
      [candle({ volume: 0 }), candle({ volume: 0 }), candle({ volume: 400 })],
      settings,
    )
    expect(rows[2]?.relativeVolume).toBeNull()
  })

  it('reports change, gap, range position, and average transaction value', () => {
    const settings = { ...defaultSettings.swing, volumePeriod: 2 }
    const rows = computeIndicators(
      [
        candle({ close: 100, volume: 10 }),
        candle({ open: 104, high: 110, low: 100, close: 108, volume: 20 }),
        candle({ open: 108, high: 108, low: 108, close: 108 }),
      ],
      settings,
    )
    expect(rows[0]).toMatchObject({ priceChange: null, openingGap: null, averageValue: null })
    expect(rows[1]?.priceChange).toBeCloseTo(0.08)
    expect(rows[1]?.openingGap).toBeCloseTo(0.04)
    expect(rows[1]?.rangePosition).toBe(0.8)
    expect(rows[1]?.averageValue).toBe((100 * 10 + 108 * 20) / 2)
    expect(rows[2]?.rangePosition).toBeNull()
  })

  it('never uses later candles', () => {
    const full = computeIndicators(candles, defaultSettings.swing)
    for (const length of [20, 51, 79]) {
      const partial = computeIndicators(candles.slice(0, length), defaultSettings.swing)
      expect(partial).toEqual(full.slice(0, length))
    }
  })
})
