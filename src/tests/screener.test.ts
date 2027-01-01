import { describe, expect, it } from 'vitest'

import { screenStock, sortRows, type ScreenerRow } from '@/core/screener/screener'
import type { MarketConditions } from '@/core/market/condition'
import { settingsSchema, type Settings } from '@/schemas/settings'
import {
  NO_CONDITIONS,
  shortSettings,
  SIGNAL_INDEX,
  stockWithBpjsSignal,
  stockWithSignal,
  TRADING_DATES,
} from './backtestFixture'

const SIGNAL_DATE = TRADING_DATES[SIGNAL_INDEX]!
const EVENING = Date.parse(`${SIGNAL_DATE}T20:00:00+07:00`)
const conditions = (condition: 'bullish' | 'sideways' | 'bearish'): MarketConditions =>
  new Map([[SIGNAL_DATE, { close: 1, emaFast: 1, emaSlow: 1, change: 0, condition }]])

const change = (overrides: {
  general?: Partial<Settings['general']>
  swing?: Partial<Settings['swing']>
  ranking?: Partial<Settings['ranking']>
}) =>
  settingsSchema.parse({
    general: overrides.general,
    swing: { ...shortSettings.swing, ...overrides.swing },
    ranking: overrides.ranking,
  })

const screen = (settings = shortSettings, market = conditions('bullish'), now = EVENING) =>
  screenStock('swing', 'TEST', stockWithSignal([]), settings, market, now)

describe('screener status', () => {
  it('meets the criteria on the signal day', () => {
    expect(screen()).toMatchObject({ status: 'met', signal: { candle: { date: SIGNAL_DATE } } })
  })

  it('watches a stock whose trend passes while RSI is still low', () => {
    expect(screen(change({ swing: { rsiLevel: 99 } })).status).toBe('watch')
  })

  it('does not watch a stock that crossed without enough volume', () => {
    expect(screen(change({ swing: { volumeMultiplier: 9 } })).status).toBe('unmet')
  })

  it.each([
    ['liquidity', { minAverageValueBillion: 1000 }, conditions('bullish')],
    ['the market', { rejectBearishMarket: true }, conditions('bearish')],
    ['an unknown market', { rejectBearishMarket: true }, NO_CONDITIONS],
  ])('neither meets nor watches when %s fails, however high the score', (_, general, market) => {
    const ranking = { trend: 0, momentum: 100, volume: 0, liquidity: 0, market: 0, signal: 0 }
    const crossed = screen(change({ general, ranking }), market)
    expect(crossed).toMatchObject({ status: 'unmet', score: 100 })
    expect(screen(change({ general, swing: { rsiLevel: 99 } }), market).status).toBe('unmet')
  })

  it('separates missing, stale and short data, without a score', () => {
    const missing = screenStock('swing', 'TEST', null, shortSettings, NO_CONDITIONS, EVENING)
    expect(missing).toMatchObject({ status: 'unavailable', signal: null, score: null })
    const nextEvening = Date.parse(`${TRADING_DATES[SIGNAL_INDEX + 1]}T20:00:00+07:00`)
    expect(screen(shortSettings, NO_CONDITIONS, nextEvening).status).toBe('unavailable')
    expect(screen(settingsSchema.parse({})).status).toBe('insufficient')
  })
})

describe('BPJS status', () => {
  const screenBpjs = (rules: Partial<Settings['bpjs']> = {}) => {
    const settings = settingsSchema.parse({
      swing: shortSettings.swing,
      bpjs: { ...shortSettings.bpjs, ...rules },
    })
    return screenStock('bpjs', 'TEST', stockWithBpjsSignal([]), settings, NO_CONDITIONS, EVENING)
  }

  it('meets the criteria, or watches a rising stock without a strong close or volume', () => {
    expect(screenBpjs().status).toBe('met')
    expect(screenBpjs({ minRangePositionPercent: 90 }).status).toBe('watch')
    expect(screenBpjs({ volumeMultiplier: 2 }).status).toBe('watch')
  })

  it('rates the trend from its own EMA', () => {
    const { signal, scoreParts } = screenBpjs()
    const { emaFast, atr } = signal!.indicators
    const trend = scoreParts.find(({ key }) => key === 'trend')!
    expect(trend.points).toBeCloseTo((trend.maximum * (1040 - emaFast!)) / atr! / 3, 9)
  })
})

describe('BSJP status', () => {
  const screenAt = (time: string) => {
    const now = Date.parse(`${SIGNAL_DATE}T${time}:00+07:00`)
    const data = stockWithBpjsSignal([], {
      isLastCandleProvisional: true,
      marketTime: new Date(now - 10 * 60_000).toISOString(),
    })
    return screenStock('bsjp', 'TEST', data, shortSettings, NO_CONDITIONS, now)
  }

  it('has a result from the unfinished candle near the close only', () => {
    expect(screenAt('15:40')).toMatchObject({
      status: 'met',
      signal: { candle: { date: SIGNAL_DATE } },
    })
    expect(screenAt('14:00')).toMatchObject({ status: 'unavailable', signal: null, score: null })
  })
})

describe('score', () => {
  const only = (key: keyof Settings['ranking']) =>
    change({
      ranking: { trend: 0, momentum: 0, volume: 0, liquidity: 0, market: 0, signal: 0, [key]: 7 },
    })

  it.each([
    ['momentum', 100],
    // Volume is 1.5 times the average: a quarter of the way from 1 to 3 times.
    ['volume', 25],
    // The two-day average is (980 x 20 million + 1040 x 30 million) / 2 = Rp25.4 billion.
    ['liquidity', 25],
    ['market', 100],
    ['signal', 100],
  ] as const)('rates %s alone as %i', (key, score) => {
    expect(screen(only(key)).score).toBe(score)
  })

  it('gives the market half when sideways and nothing when bearish or unknown', () => {
    const scoreIn = (market: MarketConditions) => screen(only('market'), market).score
    expect(scoreIn(conditions('sideways'))).toBe(50)
    expect(scoreIn(conditions('bearish'))).toBe(0)
    expect(scoreIn(NO_CONDITIONS)).toBe(0)
  })

  it('adds up to the score, whatever the weights total', () => {
    const { score, scoreParts } = screen(change({ ranking: { trend: 50, signal: 80 } }))
    const sum = (key: 'points' | 'maximum') =>
      scoreParts.reduce((total, part) => total + part[key], 0)
    expect(sum('maximum')).toBeCloseTo(100, 9)
    expect(score).toBe(Math.round(sum('points')))
  })
})

it('sorts by the chosen value, then code, with missing values last', () => {
  const row = (code: string, score: number | null): ScreenerRow => ({
    ...screenStock('swing', code, null, shortSettings, NO_CONDITIONS, EVENING),
    score,
  })
  const rows = [row('CCCC', null), row('BBBB', 40), row('AAAA', 40), row('DDDD', 90)]
  const codes = (sorted: ScreenerRow[]) => sorted.map(({ code }) => code)
  expect(codes(sortRows(rows, 'score'))).toEqual(['DDDD', 'AAAA', 'BBBB', 'CCCC'])
  expect(codes(sortRows(rows, 'code'))).toEqual(['AAAA', 'BBBB', 'CCCC', 'DDDD'])
})
