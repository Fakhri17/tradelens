import { describe, expect, it } from 'vitest'

import type { IndicatorRow } from '@/core/indicators/indicators'
import {
  computeStrategyIndicators,
  evaluateCriteria,
  getBsjpWindow,
  getMinimumCandles,
  getSignal,
  getSignalDates,
  getTradingPlan,
  type EvaluatedSignal,
} from '@/core/strategies/strategies'
import { backtestStock } from '@/core/backtest/backtestStock'
import type { Candle, MarketData } from '@/schemas/market'
import { defaultSettings, settingsSchema } from '@/schemas/settings'
import type { StrategyName } from '@/schemas/strategy'
import {
  NO_CONDITIONS,
  shortSettings,
  SIGNAL_INDEX,
  stockWithBpjsSignal,
  stockWithSignal,
  TRADING_DATES,
} from './backtestFixture'

const LENGTH = getMinimumCandles('swing', defaultSettings)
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

describe('Swing criteria', () => {
  it('passes when every rule holds, with RSI exactly at the level the day before', () => {
    const criteria = evaluateCriteria(
      'swing',
      candles,
      rows(),
      LAST,
      defaultSettings,
      NO_CONDITIONS,
    )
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
    const criteria = evaluateCriteria(
      'swing',
      candles,
      rows(last),
      LAST,
      defaultSettings,
      NO_CONDITIONS,
    )
    const failed = Object.entries(criteria!).flatMap(([key, passed]) => (passed ? [] : [key]))
    expect(failed).toEqual([name])
  })

  it('does not count RSI that was already above the level', () => {
    expect(
      evaluateCriteria('swing', candles, rows({}, 45.1), LAST, defaultSettings, NO_CONDITIONS)
        ?.rsiCrossover,
    ).toBe(false)
  })

  it('uses changed settings', () => {
    const settings = {
      ...defaultSettings,
      general: { ...defaultSettings.general, minAverageValueBillion: 11 },
      swing: { ...defaultSettings.swing, volumeMultiplier: 1.5 },
    }
    expect(evaluateCriteria('swing', candles, rows(), LAST, settings, NO_CONDITIONS)).toMatchObject(
      {
        liquidity: false,
        volumeAboveAverage: false,
      },
    )
  })

  it('has no result without enough history or with a missing indicator', () => {
    expect(
      evaluateCriteria('swing', candles, rows(), LAST - 1, defaultSettings, NO_CONDITIONS),
    ).toBeNull()
    expect(
      evaluateCriteria(
        'swing',
        candles,
        rows({ relativeVolume: null }),
        LAST,
        defaultSettings,
        NO_CONDITIONS,
      ),
    ).toBeNull()
  })
})

describe('getSignal', () => {
  it.each([
    ['met', {}],
    ['watch', { rsi: 44 }],
    ['unmet', { rsi: 44, emaFast: 100 }],
  ] as const)('is %s', (status, last) => {
    expect(
      getSignal('swing', marketData(), rows(last), defaultSettings, NO_CONDITIONS, HOLIDAY).status,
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
    const signal = getSignal(
      'swing',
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
    expect(getSignal('swing', marketData(), rows(), defaultSettings, NO_CONDITIONS, now)).toEqual({
      status: 'stale',
    })
  })

  it('reports a short history as insufficient', () => {
    const data = marketData({ candles: candles.slice(1) })
    const signal = getSignal(
      'swing',
      data,
      rows().slice(1),
      defaultSettings,
      NO_CONDITIONS,
      HOLIDAY,
    )
    expect(signal).toEqual({ status: 'insufficient' })
  })
})

it('adds the IHSG rule only when its filter is on', () => {
  const settings = settingsSchema.parse({ general: { rejectBearishMarket: true } })
  const row = { close: 1, emaFast: 1, emaSlow: 1, change: 0 }
  const marketOn = (condition: 'sideways' | 'bearish') =>
    evaluateCriteria(
      'swing',
      candles,
      rows(),
      LAST,
      settings,
      new Map([['2026-12-30', { ...row, condition }]]),
    )?.market
  expect(marketOn('sideways')).toBe(true)
  expect(marketOn('bearish')).toBe(false)
  expect(evaluateCriteria('swing', candles, rows(), LAST, settings, NO_CONDITIONS)?.market).toBe(
    false,
  )
  expect(
    evaluateCriteria('swing', candles, rows(), LAST, defaultSettings, NO_CONDITIONS),
  ).not.toHaveProperty('market')
})

describe('getTradingPlan', () => {
  const signal: EvaluatedSignal = {
    strategy: 'swing',
    status: 'met',
    candle: { ...candles[0]!, close: 1000 },
    indicators: { ...passing, atr: 30 },
    previousRsi: 44,
    marketCondition: 'bullish',
    criteria: {},
    marketTime: '2026-12-30T09:14:00.000Z',
    worstOpeningGap: 0,
  }

  it('measures stop and target from the last close, for the next trading day', () => {
    expect(getTradingPlan(signal, defaultSettings, HOLIDAY)).toEqual({
      entryDate: '2027-01-04',
      isEntryPassed: false,
      entry: 1000,
      highestEntry: null,
      stop: 955,
      target: 1070,
      targetFromDay: 2,
      maxHoldingDays: 10,
    })
  })

  it('says so once the market of the entry day has opened', () => {
    const at = (time: string) => Date.parse(`2027-01-04T${time}:00+07:00`)
    expect(getTradingPlan(signal, defaultSettings, at('08:59')).isEntryPassed).toBe(false)
    expect(getTradingPlan(signal, defaultSettings, at('09:00')).isEntryPassed).toBe(true)
  })
})

describe('BPJS', () => {
  const strong: Partial<IndicatorRow> = { emaFast: 109, rangePosition: 0.75, relativeVolume: 1.6 }
  const evaluate = (last: Partial<IndicatorRow>, index = LAST) =>
    evaluateCriteria(
      'bpjs',
      candles,
      rows({ ...strong, ...last }),
      index,
      defaultSettings,
      NO_CONDITIONS,
    )

  it('passes when every rule holds, with the close exactly at 75% of the range', () => {
    expect(evaluate({})).toEqual({
      closeAboveEmaFast: true,
      closeNearHigh: true,
      volumeAboveAverage: true,
      liquidity: true,
    })
  })

  it.each([
    ['closeAboveEmaFast', { emaFast: 110 }],
    ['closeNearHigh', { rangePosition: 0.7499 }],
    ['closeNearHigh', { rangePosition: null }],
    ['volumeAboveAverage', { relativeVolume: 1.5 }],
    ['liquidity', { averageValue: 9_999_999_999 }],
  ] as const)('fails only %s for %j', (name, last) => {
    const failed = Object.entries(evaluate(last)!).flatMap(([key, passed]) => (passed ? [] : [key]))
    expect(failed).toEqual([name])
  })

  it('needs fewer candles than Swing and no RSI', () => {
    expect(getMinimumCandles('bpjs', defaultSettings)).toBe(60)
    const list = Array.from({ length: LENGTH }, () => ({ ...passing, ...strong, rsi: null }))
    const at = (index: number) =>
      evaluateCriteria('bpjs', candles, list, index, defaultSettings, NO_CONDITIONS)
    expect(at(58)).toBeNull()
    expect(at(59)).toMatchObject({ closeNearHigh: true })
  })

  it('plans stop, target and the highest open that is still bought', () => {
    const signal: EvaluatedSignal = {
      strategy: 'bpjs',
      status: 'met',
      candle: { ...candles[0]!, close: 1040 },
      indicators: passing,
      previousRsi: null,
      marketCondition: 'unknown',
      criteria: {},
      marketTime: '2026-12-30T09:14:00.000Z',
      worstOpeningGap: 0,
    }
    expect(getTradingPlan(signal, defaultSettings, HOLIDAY)).toMatchObject({
      entry: 1040,
      highestEntry: 1060,
      stop: 1015,
      target: 1075,
      targetFromDay: 1,
      maxHoldingDays: 1,
    })
  })
})

describe('BSJP', () => {
  const TODAY = '2027-01-04'
  const at = (time: string, date = TODAY) => Date.parse(`${date}T${time}:00+07:00`)
  const strong: Partial<IndicatorRow> = { emaFast: 109, rangePosition: 0.75, relativeVolume: 1.6 }
  const withToday = (today: Partial<Candle> = {}) => [
    ...candles.slice(1),
    { ...candles[0]!, date: TODAY, ...today },
  ]
  const evaluate = (today: Partial<Candle> = {}, settings = defaultSettings) =>
    evaluateCriteria(
      'bsjp',
      withToday(today),
      rows(strong),
      LAST,
      settings,
      new Map([
        ['2026-12-30', { close: 1, emaFast: 1, emaSlow: 1, change: 0, condition: 'bullish' }],
        [TODAY, { close: 1, emaFast: 1, emaSlow: 1, change: 0, condition: 'bearish' }],
      ]),
    )
  const signalAt = (now: string, marketTime: string, last: Partial<IndicatorRow> = {}) =>
    getSignal(
      'bsjp',
      marketData({
        isLastCandleProvisional: true,
        marketTime: new Date(at(marketTime)).toISOString(),
        candles: withToday(),
      }),
      rows({ ...strong, ...last }),
      defaultSettings,
      NO_CONDITIONS,
      at(now),
    )

  it('rejects a price that touched the upper limit, even when it fell back', () => {
    // The previous close is 110, so the limit is 110 x 1.35 = 148.
    expect(evaluate({ high: 147 })).toEqual({
      closeAboveEmaFast: true,
      closeNearHigh: true,
      volumeAboveAverage: true,
      belowUpperLimit: true,
      liquidity: true,
    })
    expect(evaluate({ high: 148 })?.belowUpperLimit).toBe(false)
    const unfiltered = settingsSchema.parse({ bsjp: { rejectUpperLimit: false } })
    expect(evaluate({ high: 148 }, unfiltered)).not.toHaveProperty('belowUpperLimit')
  })

  it('uses the IHSG of the day before, because that of today is not final', () => {
    const filtered = settingsSchema.parse({ general: { rejectBearishMarket: true } })
    expect(evaluate({}, filtered)?.market).toBe(true)
  })

  it.each([
    ['closed', '15:31', '15:30'],
    ['met', '15:32', '15:17'],
    ['delayed', '15:32', '15:16'],
    ['met', '16:01', '15:50'],
    ['closed', '16:02', '16:01'],
  ])('is %s at %s with prices from %s', (status, now, marketTime) => {
    expect(signalAt(now, marketTime).status).toBe(status)
  })

  it('reads the unfinished candle and reports its time and the worst overnight gap', () => {
    expect(signalAt('15:40', '15:30', { openingGap: -0.04 })).toMatchObject({
      candle: { date: TODAY },
      marketTime: '2027-01-04T08:30:00.000Z',
      worstOpeningGap: -0.04,
    })
  })

  it('gives no signal from the last final close while today is missing', () => {
    const data = marketData({ marketTime: new Date(at('15:35')).toISOString() })
    expect(
      getSignal('bsjp', data, rows(strong), defaultSettings, NO_CONDITIONS, at('15:40')),
    ).toEqual({ status: 'delayed' })
  })

  it('only watches a rising stock that can still meet the criteria today', () => {
    expect(signalAt('15:40', '15:30', { relativeVolume: 1 }).status).toBe('watch')
    const touched = marketData({
      isLastCandleProvisional: true,
      marketTime: new Date(at('15:30')).toISOString(),
      candles: withToday({ high: 148 }),
    })
    expect(
      getSignal('bsjp', touched, rows(strong), defaultSettings, NO_CONDITIONS, at('15:40')).status,
    ).toBe('unmet')
  })

  it('moves to the next trading day once the window is over', () => {
    const today = { start: at('15:32'), end: at('16:02') }
    expect(getBsjpWindow(defaultSettings, at('08:00'))).toEqual(today)
    expect(getBsjpWindow(defaultSettings, at('16:01'))).toEqual(today)
    // 5 January 2027 is a holiday.
    expect(getBsjpWindow(defaultSettings, at('16:02')).start).toBe(at('15:32', '2027-01-06'))
    expect(getBsjpWindow(defaultSettings, HOLIDAY)).toEqual(today)
  })

  it('plans to buy today, without stop and target', () => {
    const signal = signalAt('15:40', '15:30') as EvaluatedSignal
    expect(getTradingPlan(signal, defaultSettings, at('15:40'))).toMatchObject({
      entryDate: TODAY,
      isEntryPassed: false,
      entry: 110,
      highestEntry: null,
      stop: null,
      target: null,
    })
  })
})

describe('getSignalDates', () => {
  const calm = Array.from({ length: 6 }, (): [number, number, number, number] => [
    1040, 1045, 1035, 1040,
  ])
  const find = (strategy: StrategyName, { candles }: MarketData, settings = shortSettings) =>
    getSignalDates(
      strategy,
      candles,
      computeStrategyIndicators(strategy, candles, settings),
      settings,
      NO_CONDITIONS,
    )

  it('finds only the day that met every rule', () => {
    expect(find('swing', stockWithSignal(calm))).toEqual([TRADING_DATES[SIGNAL_INDEX]])
    expect(find('bpjs', stockWithBpjsSignal(calm))).toEqual([TRADING_DATES[SIGNAL_INDEX]])
  })

  it.each(['swing', 'bpjs', 'bsjp'] as const)('marks every %s day the backtest acts on', (name) => {
    const data = name === 'swing' ? stockWithSignal(calm) : stockWithBpjsSignal(calm)
    const period = { from: TRADING_DATES[0]!, to: TRADING_DATES.at(-1)! }
    const { trades, skipped } = backtestStock(name, data, shortSettings, period, NO_CONDITIONS)
    const used = [...trades, ...skipped].map(({ signalDate }) => signalDate)
    expect(used.length).toBeGreaterThan(0)
    expect(find(name, data)).toEqual(expect.arrayContaining(used))
  })

  it('finds nothing when the IHSG filter has no data', () => {
    const settings = {
      ...shortSettings,
      general: { ...shortSettings.general, rejectBearishMarket: true },
    }
    expect(find('swing', stockWithSignal(calm), settings)).toEqual([])
  })
})
