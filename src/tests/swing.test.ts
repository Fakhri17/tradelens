import { describe, expect, it } from 'vitest'

import type { IndicatorRow } from '@/core/indicators/indicators'
import {
  evaluateSwing,
  getMinimumCandles,
  getSwingSignal,
  getTradingPlan,
  type EvaluatedSignal,
} from '@/core/strategies/swing'
import type { Candle, MarketData } from '@/schemas/market'
import { defaultSettings, settingsSchema } from '@/schemas/settings'
import { NO_CONDITIONS } from './backtestFixture'

const LENGTH = getMinimumCandles(defaultSettings.swing)
const LAST = LENGTH - 1
const HOLIDAY = Date.parse('2027-01-01T14:00:00+07:00')

const passing: IndicatorRow = {
  emaFast: 105,
  emaSlow: 100,
  rsi: 46,
  atr: 3,
  relativeVolume: 1.2,
  averageValue: 10_000_000_000,
  priceChange: 0,
  openingGap: 0,
  rangePosition: 0.5,
}

const candles: Candle[] = Array.from({ length: LENGTH }, () => ({
  date: '2026-12-30',
  open: 108,
  high: 112,
  low: 104,
  close: 110,
  adjClose: 110,
  volume: 1000,
}))

function rows(last: Partial<IndicatorRow> = {}, previousRsi: number | null = 45) {
  const list = Array.from({ length: LENGTH }, () => ({ ...passing }))
  list[LAST - 1]!.rsi = previousRsi
  Object.assign(list[LAST]!, last)
  return list
}

function marketData(overrides: Partial<MarketData> = {}): MarketData {
  return {
    code: 'TEST',
    name: 'PT Contoh Tbk',
    source: 'Test',
    marketTime: '2026-12-30T09:14:00.000Z',
    fetchedAt: '2026-12-31T01:00:00.000Z',
    isLastCandleProvisional: false,
    skippedCandles: 0,
    candles,
    corporateActions: [],
    ...overrides,
  }
}

describe('evaluateSwing', () => {
  it('passes when every rule holds, with RSI exactly at the level the day before', () => {
    const criteria = evaluateSwing(candles, rows(), LAST, defaultSettings, NO_CONDITIONS)
    expect(criteria).toEqual({
      closeAboveEmaSlow: true,
      emaFastAboveEmaSlow: true,
      rsiCrossover: true,
      volumeAboveAverage: true,
      liquidity: true,
    })
  })

  it.each([
    ['closeAboveEmaSlow', { emaSlow: 110, emaFast: 111 }],
    ['emaFastAboveEmaSlow', { emaFast: 100 }],
    ['rsiCrossover', { rsi: 45 }],
    ['volumeAboveAverage', { relativeVolume: 1 }],
    ['liquidity', { averageValue: 9_999_999_999 }],
  ] as const)('fails only %s at its boundary', (name, last) => {
    const criteria = evaluateSwing(candles, rows(last), LAST, defaultSettings, NO_CONDITIONS)
    const failed = Object.entries(criteria!).flatMap(([key, passed]) => (passed ? [] : [key]))
    expect(failed).toEqual([name])
  })

  it('does not count RSI that was already above the level', () => {
    expect(
      evaluateSwing(candles, rows({}, 45.1), LAST, defaultSettings, NO_CONDITIONS)?.rsiCrossover,
    ).toBe(false)
  })

  it('uses changed settings', () => {
    const settings = {
      ...defaultSettings,
      general: { ...defaultSettings.general, minAverageValueBillion: 11 },
      swing: { ...defaultSettings.swing, volumeMultiplier: 1.5 },
    }
    expect(evaluateSwing(candles, rows(), LAST, settings, NO_CONDITIONS)).toMatchObject({
      liquidity: false,
      volumeAboveAverage: false,
    })
  })

  it('has no result without enough history or with a missing indicator', () => {
    expect(evaluateSwing(candles, rows(), LAST - 1, defaultSettings, NO_CONDITIONS)).toBeNull()
    expect(
      evaluateSwing(candles, rows({ relativeVolume: null }), LAST, defaultSettings, NO_CONDITIONS),
    ).toBeNull()
  })
})

describe('getSwingSignal', () => {
  it.each([
    ['met', {}],
    ['unmet', { rsi: 44 }],
  ] as const)('is %s', (status, last) => {
    expect(
      getSwingSignal(marketData(), rows(last), defaultSettings, NO_CONDITIONS, HOLIDAY).status,
    ).toBe(status)
  })

  it('ignores the unfinished candle of an open session', () => {
    const now = Date.parse('2027-01-04T10:00:00+07:00')
    const today: Candle = { ...candles[0]!, date: '2027-01-04', close: 1, low: 1 }
    const data = marketData({
      isLastCandleProvisional: true,
      marketTime: '2027-01-04T02:55:00.000Z',
      candles: [...candles, today],
    })
    const signal = getSwingSignal(
      data,
      [...rows(), { ...passing, rsi: 1 }],
      defaultSettings,
      NO_CONDITIONS,
      now,
    )
    expect(signal).toMatchObject({ status: 'met', candle: { date: '2026-12-30' } })
  })

  it('gives no signal from stale data', () => {
    const now = Date.parse('2027-01-04T17:00:00+07:00')
    expect(getSwingSignal(marketData(), rows(), defaultSettings, NO_CONDITIONS, now)).toEqual({
      status: 'stale',
    })
  })

  it('reports a short history as insufficient', () => {
    const data = marketData({ candles: candles.slice(1) })
    const signal = getSwingSignal(data, rows().slice(1), defaultSettings, NO_CONDITIONS, HOLIDAY)
    expect(signal).toEqual({ status: 'insufficient' })
  })
})

it('adds the IHSG rule only when its filter is on', () => {
  const settings = settingsSchema.parse({ general: { rejectBearishMarket: true } })
  const row = { close: 1, emaFast: 1, emaSlow: 1, change: 0 }
  const marketOn = (condition: 'sideways' | 'bearish') =>
    evaluateSwing(candles, rows(), LAST, settings, new Map([['2026-12-30', { ...row, condition }]]))
      ?.market
  expect(marketOn('sideways')).toBe(true)
  expect(marketOn('bearish')).toBe(false)
  expect(evaluateSwing(candles, rows(), LAST, settings, NO_CONDITIONS)?.market).toBe(false)
  expect(evaluateSwing(candles, rows(), LAST, defaultSettings, NO_CONDITIONS)).not.toHaveProperty(
    'market',
  )
})

describe('getTradingPlan', () => {
  const signal: EvaluatedSignal = {
    status: 'met',
    candle: { ...candles[0]!, close: 1000 },
    indicators: { ...passing, atr: 30 },
    previousRsi: 44,
    marketCondition: 'bullish',
    criteria: {} as EvaluatedSignal['criteria'],
  }

  it('measures stop and target from the last close, for the next trading day', () => {
    expect(getTradingPlan(signal, defaultSettings, HOLIDAY)).toEqual({
      entryDate: '2027-01-04',
      isEntryPassed: false,
      entry: 1000,
      stop: 955,
      target: 1070,
    })
  })

  it('says so once the market of the entry day has opened', () => {
    const at = (time: string) => Date.parse(`2027-01-04T${time}:00+07:00`)
    expect(getTradingPlan(signal, defaultSettings, at('08:59')).isEntryPassed).toBe(false)
    expect(getTradingPlan(signal, defaultSettings, at('09:00')).isEntryPassed).toBe(true)
  })
})
