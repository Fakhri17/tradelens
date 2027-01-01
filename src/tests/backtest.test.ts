import { describe, expect, it } from 'vitest'

import { backtestStock } from '@/core/backtest/backtestStock'
import { compareStrategies, runBacktest, splitPeriod } from '@/core/backtest/runBacktest'
import type { MarketCondition, MarketConditions } from '@/core/market/condition'
import { settingsSchema, type Settings } from '@/schemas/settings'
import {
  NO_CONDITIONS,
  shortSettings,
  SIGNAL_INDEX,
  stockWithBpjsSignal,
  stockWithSignal,
  TRADING_DATES,
} from './backtestFixture'

type AfterSignal = Parameters<typeof stockWithSignal>[0]

const ALL = { from: TRADING_DATES[0]!, to: TRADING_DATES.at(-1)! }
const flat: AfterSignal[number] = [1050, 1050, 1050, 1050]
const flatDays = (count: number): AfterSignal => Array.from({ length: count }, () => flat)
const day = (number: number) => TRADING_DATES[SIGNAL_INDEX + number]!

const firstTrade = (afterSignal: AfterSignal, settings: Settings = shortSettings) =>
  backtestStock('swing', stockWithSignal(afterSignal), settings, ALL, NO_CONDITIONS).trades[0]

const skipReasons = (afterSignal: AfterSignal, settings: Settings = shortSettings) => {
  const { trades, skipped } = backtestStock(
    'swing',
    stockWithSignal(afterSignal),
    settings,
    ALL,
    NO_CONDITIONS,
  )
  expect(trades).toEqual([])
  return skipped.map(({ reason }) => reason)
}

describe('Swing entry', () => {
  it('buys at the next open plus slippage, with stop and target on valid ticks', () => {
    expect(firstTrade([[1040, 1060, 1030, 1050], ...flatDays(9)])).toMatchObject({
      signalDate: TRADING_DATES[SIGNAL_INDEX],
      entryDate: day(1),
      entryPrice: 1045,
      stop: 990,
      target: 1130,
      shares: 9500,
    })
  })

  it.each<[string, AfterSignal, string]>([
    ['there is no next candle yet', [], 'noCandle'],
    ['the next trading day has no candle', [null, flat], 'suspended'],
    ['nothing traded on the next day', [[1040, 1040, 1040, 1040, 0], flat], 'suspended'],
    ['the stock opens at the upper limit', [[1300, 1300, 1200, 1250], flat], 'upperLimit'],
  ])('does not trade when %s', (_, afterSignal, reason) => {
    expect(skipReasons(afterSignal)).toEqual([reason])
  })

  it('does not trade when the budget is smaller than one lot', () => {
    const settings = { ...shortSettings, backtest: { ...shortSettings.backtest } }
    settings.backtest.capitalPerStockMillion = 0.1
    expect(skipReasons(flatDays(3), settings)).toEqual(['tooExpensive'])
  })

  it('limits the order to 1% of the average daily value', () => {
    const settings = { ...shortSettings, backtest: { ...shortSettings.backtest } }
    settings.backtest.capitalPerStockMillion = 100_000
    expect(firstTrade(flatDays(3), settings)?.shares).toBe(240_300)
  })
})

describe('Swing exit', () => {
  it.each<[string, AfterSignal, object]>([
    [
      'at the close of day 10',
      flatDays(12),
      { exitReason: 'time', exitDate: day(10), days: 10, exitPrice: 1045 },
    ],
    [
      'at the stop on the entry day',
      [[1040, 1060, 985, 1050], ...flatDays(3)],
      { exitReason: 'stop', exitDate: day(1), days: 1, exitPrice: 985 },
    ],
    [
      'at the target from day 2, not on the entry day',
      [[1040, 1200, 1040, 1050], [1050, 1135, 1050, 1100], flat],
      { exitReason: 'target', exitDate: day(2), exitPrice: 1125 },
    ],
    [
      'at the stop when one candle touches both stop and target',
      [flat, [1050, 1200, 980, 1100], flat],
      { exitReason: 'stop', exitDate: day(2), exitPrice: 995 },
    ],
    [
      'at the open when it gaps below the stop',
      [flat, [985, 1200, 980, 1000], flat],
      { exitReason: 'stop', exitDate: day(2), exitPrice: 980 },
    ],
    [
      'at the open when it gaps above the target, even if the stop is touched later',
      [flat, [1150, 1150, 980, 1000], flat],
      { exitReason: 'target', exitDate: day(2), exitPrice: 1145 },
    ],
    [
      'a day later when the price was locked at the lower limit',
      [flat, [980, 980, 980, 980], [930, 950, 925, 940], flat],
      { exitReason: 'stop', exitDate: day(3), exitPrice: 925 },
    ],
    [
      'never below the lower limit',
      [flat, [980, 990, 980, 980], flat],
      { exitReason: 'stop', exitDate: day(2), exitPrice: 980 },
    ],
    [
      'at the next open when trading was suspended on day 10',
      [...flatDays(9), null, [1060, 1070, 1055, 1065], flat],
      { exitReason: 'time', exitDate: day(11), days: 11, exitPrice: 1055 },
    ],
  ])('sells %s', (_, afterSignal, expected) => {
    expect(firstTrade(afterSignal)).toMatchObject(expected)
  })

  it('subtracts fees and slippage on both sides', () => {
    const trade = firstTrade([[1040, 1060, 1030, 1050], ...flatDays(9)])!
    expect(trade.grossProfit).toBe(95_000)
    expect(trade.costs).toBe(95_000 + 14_891.25 + 24_818.75)
    expect(trade.netProfit).toBe(-39_710)
    expect(trade.netReturn).toBeCloseTo(-39_710 / 9_942_391.25, 12)
    expect(trade.marks.at(-1)).toEqual({ date: trade.exitDate, profit: trade.netProfit })
  })

  it('adds dividends that go ex after the entry date, up to the exit date', () => {
    const dividend = (date: string) => ({ type: 'dividend' as const, date, amount: 10 })
    const run = (dates: string[]) =>
      backtestStock(
        'swing',
        stockWithSignal(flatDays(12), { corporateActions: dates.map(dividend) }),
        shortSettings,
        ALL,
        NO_CONDITIONS,
      ).trades[0]!.grossProfit
    expect(run([day(2), day(10)]) - run([day(1), day(11)])).toBe(2 * 10 * 9400)
  })
})

describe('periods', () => {
  it('keeps a position that is still held at the end apart from closed trades', () => {
    const result = runBacktest(
      'swing',
      [stockWithSignal(flatDays(12))],
      shortSettings,
      { ...ALL, to: day(4) },
      NO_CONDITIONS,
    )
    expect(result.trades).toEqual([])
    expect(result.openTrades).toMatchObject([{ exitReason: 'open', exitDate: day(4) }])
    expect(result.metrics).toMatchObject({ trades: 0, netProfit: 0 })
  })

  it('ignores an unfinished candle', () => {
    const data = stockWithSignal([flat, [1050, 1200, 1050, 1200]], {
      isLastCandleProvisional: true,
    })
    expect(backtestStock('swing', data, shortSettings, ALL, NO_CONDITIONS).trades).toMatchObject([
      { exitReason: 'open', exitDate: day(1) },
    ])
  })

  it('gives the same result whether or not later candles exist', () => {
    const until = { ...ALL, to: day(5) }
    const later: AfterSignal = [[1050, 1400, 700, 900], ...flatDays(5)]
    const short = backtestStock(
      'swing',
      stockWithSignal(flatDays(5)),
      shortSettings,
      until,
      NO_CONDITIONS,
    )
    const long = backtestStock(
      'swing',
      stockWithSignal([...flatDays(5), ...later]),
      shortSettings,
      until,
      NO_CONDITIONS,
    )
    expect(long).toEqual(short)
  })

  it('starts testing only after the warm-up', () => {
    const result = runBacktest(
      'swing',
      [stockWithSignal(flatDays(2))],
      shortSettings,
      ALL,
      NO_CONDITIONS,
    )
    expect(result.firstTestedDate).toBe(TRADING_DATES[SIGNAL_INDEX])
    expect(result.untestedCodes).toEqual([])

    const early = { ...ALL, to: TRADING_DATES[3]! }
    expect(
      runBacktest('swing', [stockWithSignal([])], shortSettings, early, NO_CONDITIONS),
    ).toMatchObject({
      firstTestedDate: null,
      untestedCodes: ['TEST'],
      metrics: { trades: 0, exposure: null },
      buyAndHold: { equity: [] },
    })
  })

  it('splits 70/30 by date, across all stocks', () => {
    const short = stockWithSignal(flatDays(1))
    expect(splitPeriod([short, stockWithSignal(flatDays(11))])).toEqual({
      inSample: { from: TRADING_DATES[0], to: TRADING_DATES[13] },
      outOfSample: { from: TRADING_DATES[14], to: TRADING_DATES[19] },
    })
    expect(splitPeriod([])).toBeNull()
  })
})

it('compares with buying at the first possible open and selling at the last close', () => {
  const data = stockWithSignal([[1040, 1060, 1030, 1050], ...flatDays(8), [1100, 1100, 1090, 1100]])
  const { buyAndHold } = runBacktest('swing', [data], shortSettings, ALL, NO_CONDITIONS)
  expect(buyAndHold.metrics).toMatchObject({ trades: 1, grossProfit: 60 * 9500 })
  expect(buyAndHold.metrics.netProfit).toBeCloseTo(
    (1095 - 1045) * 9500 - 1045 * 9500 * 0.0015 - 1095 * 9500 * 0.0025,
    6,
  )
})

describe('the IHSG filter', () => {
  const filtered = settingsSchema.parse({
    ...shortSettings,
    general: { rejectBearishMarket: true },
  })
  const conditionsOn = (date: string, condition: MarketCondition): MarketConditions =>
    new Map([[date, { close: 1, emaFast: 1, emaSlow: 1, change: 0, condition }]])

  it.each([
    ['bullish', 1],
    ['sideways', 1],
    ['bearish', 0],
    ['unknown', 0],
  ] as const)('with a %s market on the signal day leaves %i trade', (condition, count) => {
    const conditions = conditionsOn(day(0), condition)
    const data = stockWithSignal(flatDays(12))
    expect(backtestStock('swing', data, filtered, ALL, conditions).trades).toHaveLength(count)
  })

  it('ignores the market of the day after the signal', () => {
    const conditions = conditionsOn(day(1), 'bullish')
    expect(
      backtestStock('swing', stockWithSignal(flatDays(12)), filtered, ALL, conditions).trades,
    ).toEqual([])
  })
})

describe('BPJS', () => {
  const run = (afterSignal: AfterSignal) =>
    backtestStock('bpjs', stockWithBpjsSignal(afterSignal), shortSettings, ALL, NO_CONDITIONS)

  it.each<[string, AfterSignal, object]>([
    [
      'at the close of the entry day',
      [[1040, 1060, 1025, 1050], flat],
      { exitReason: 'time', exitPrice: 1045, stop: 1020, target: 1080 },
    ],
    ['at the stop', [[1040, 1060, 1020, 1050], flat], { exitReason: 'stop', exitPrice: 1015 }],
    ['at the target', [[1040, 1080, 1025, 1050], flat], { exitReason: 'target', exitPrice: 1075 }],
    [
      'at the stop when one candle touches both stop and target',
      [[1040, 1100, 1000, 1090], flat],
      { exitReason: 'stop', exitPrice: 1015 },
    ],
  ])('buys at the open and sells the same day %s', (_, afterSignal, expected) => {
    const { trades } = run(afterSignal)
    expect(trades).toMatchObject([
      { ...expected, entryDate: day(1), exitDate: day(1), entryPrice: 1045, days: 1 },
    ])
  })

  it('cancels the order when the open is more than 2% higher', () => {
    expect(run([[1060, 1060, 1055, 1060], flat]).trades).toHaveLength(1)
    expect(run([[1065, 1065, 1055, 1060], flat])).toMatchObject({
      trades: [],
      skipped: [{ reason: 'gapUp', signalDate: day(0) }],
    })
  })

  it('sells at the next open when the entry day was locked at the lower limit', () => {
    expect(run([[970, 970, 970, 970], [950, 960, 940, 955], flat]).trades).toMatchObject([
      { exitReason: 'time', entryDate: day(1), exitDate: day(2), exitPrice: 945, days: 2 },
    ])
  })

  it('can follow a new signal from the close of the day it sold', () => {
    const { trades } = run([[1045, 1060, 1030, 1055, 80_000_000], flat, flat])
    expect(trades.map(({ entryDate }) => entryDate)).toEqual([day(1), day(2)])
  })
})

describe('BSJP', () => {
  const run = (
    afterSignal: AfterSignal,
    overrides: Parameters<typeof stockWithBpjsSignal>[1] = {},
  ) =>
    backtestStock(
      'bsjp',
      stockWithBpjsSignal(afterSignal, overrides),
      shortSettings,
      ALL,
      NO_CONDITIONS,
    )
  const weak: AfterSignal[number] = [1060, 1070, 1000, 1010]

  it('buys at the close of the signal day and sells at the next open', () => {
    const { trades } = run([weak, flat])
    expect(trades).toMatchObject([
      {
        signalDate: day(0),
        entryDate: day(0),
        exitDate: day(1),
        entryPrice: 1045,
        exitPrice: 1055,
        stop: null,
        target: null,
        exitReason: 'time',
        days: 2,
      },
    ])
    expect(trades[0]!.grossProfit).toBe((1060 - 1040) * trades[0]!.shares)
  })

  it('takes the full loss of a gap down, because there is no stop', () => {
    expect(run([[970, 1000, 968, 990], flat]).trades).toMatchObject([{ exitPrice: 968 }])
  })

  it.each<[string, AfterSignal]>([
    ['was suspended', [null, weak, flat]],
    ['had no trades', [[1040, 1040, 1040, 1040, 0], weak, flat]],
    ['was locked at the lower limit', [[970, 970, 970, 970], weak, flat]],
  ])('stays in the position when the next day %s', (_, afterSignal) => {
    expect(run(afterSignal).trades).toMatchObject([
      { entryDate: day(0), exitDate: day(2), exitPrice: 1055, days: 3 },
    ])
  })

  it('does not count a signal on the last day, and keeps a trapped position open', () => {
    expect(run([])).toMatchObject({ trades: [], skipped: [{ reason: 'noCandle' }] })
    expect(run([[970, 970, 970, 970]]).trades).toMatchObject([{ exitReason: 'open' }])
  })

  it('does not buy at the upper limit when that filter is off', () => {
    const settings = settingsSchema.parse({
      ...shortSettings,
      bsjp: { ...shortSettings.bsjp, rejectUpperLimit: false },
    })
    const limitUp: AfterSignal = [[1100, 1300, 1100, 1300, 90_000_000], flat]
    const { skipped } = backtestStock(
      'bsjp',
      stockWithBpjsSignal(limitUp),
      settings,
      ALL,
      NO_CONDITIONS,
    )
    expect(skipped).toMatchObject([{ reason: 'upperLimit', signalDate: day(1) }])
  })

  it('receives a dividend that goes ex overnight', () => {
    const dividend = { type: 'dividend' as const, date: day(1), amount: 10 }
    const [trade] = run([weak, flat], { corporateActions: [dividend] }).trades
    expect(trade!.grossProfit).toBe((1060 - 1040 + 10) * trade!.shares)
  })

  it('reuses the same money for a new trade on the evening of the sale', () => {
    const again: AfterSignal = [
      [1045, 1100, 1040, 1095, 90_000_000],
      [1110, 1110, 1000, 1005],
      flat,
    ]
    const { trades, metrics } = runBacktest(
      'bsjp',
      [stockWithBpjsSignal(again)],
      shortSettings,
      ALL,
      NO_CONDITIONS,
    )
    expect(trades.map(({ entryDate, exitDate }) => [entryDate, exitDate])).toEqual([
      [day(0), day(1)],
      [day(1), day(2)],
    ])
    const firstLoss = Math.max(0, -trades[0]!.netProfit)
    expect(metrics.capital).toBeCloseTo(10_000_000 + firstLoss, 6)
    expect(metrics.exposure).toBeLessThanOrEqual(1)
  })
})

it('compares strategies from the same first date', () => {
  const data = [stockWithSignal(flatDays(12))]
  const comparison = compareStrategies(data, shortSettings, ALL, NO_CONDITIONS)
  const first = (strategy: 'swing' | 'bpjs') =>
    runBacktest(strategy, data, shortSettings, ALL, NO_CONDITIONS).firstTestedDate
  expect(first('bpjs')! < first('swing')!).toBe(true)
  expect(comparison).toMatchObject({
    period: { from: first('swing'), to: ALL.to },
    strategies: [
      { strategy: 'swing', metrics: { trades: 1 } },
      { strategy: 'bpjs', metrics: { trades: 0 } },
      { strategy: 'bsjp', metrics: { trades: 0 } },
    ],
    buyAndHold: { trades: 1 },
  })

  const tooShort = { ...ALL, to: TRADING_DATES[6]! }
  expect(compareStrategies(data, shortSettings, tooShort, NO_CONDITIONS)).toBeNull()
})
