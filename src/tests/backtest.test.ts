import { describe, expect, it } from 'vitest'

import { runSwingBacktest, splitPeriod } from '@/core/backtest/runBacktest'
import { backtestStock } from '@/core/backtest/swing'
import type { MarketCondition, MarketConditions } from '@/core/market/condition'
import { settingsSchema, type Settings } from '@/schemas/settings'
import {
  NO_CONDITIONS,
  shortSettings,
  SIGNAL_INDEX,
  stockWithSignal,
  TRADING_DATES,
} from './backtestFixture'

type AfterSignal = Parameters<typeof stockWithSignal>[0]

const ALL = { from: TRADING_DATES[0]!, to: TRADING_DATES.at(-1)! }
const flat: AfterSignal[number] = [1050, 1050, 1050, 1050]
const flatDays = (count: number): AfterSignal => Array.from({ length: count }, () => flat)
const day = (number: number) => TRADING_DATES[SIGNAL_INDEX + number]!

const firstTrade = (afterSignal: AfterSignal, settings: Settings = shortSettings) =>
  backtestStock(stockWithSignal(afterSignal), settings, ALL, NO_CONDITIONS).trades[0]

const skipReasons = (afterSignal: AfterSignal, settings: Settings = shortSettings) => {
  const { trades, skipped } = backtestStock(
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
    const result = runSwingBacktest(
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
    expect(backtestStock(data, shortSettings, ALL, NO_CONDITIONS).trades).toMatchObject([
      { exitReason: 'open', exitDate: day(1) },
    ])
  })

  it('gives the same result whether or not later candles exist', () => {
    const until = { ...ALL, to: day(5) }
    const later: AfterSignal = [[1050, 1400, 700, 900], ...flatDays(5)]
    const short = backtestStock(stockWithSignal(flatDays(5)), shortSettings, until, NO_CONDITIONS)
    const long = backtestStock(
      stockWithSignal([...flatDays(5), ...later]),
      shortSettings,
      until,
      NO_CONDITIONS,
    )
    expect(long).toEqual(short)
  })

  it('starts testing only after the warm-up', () => {
    const result = runSwingBacktest(
      [stockWithSignal(flatDays(2))],
      shortSettings,
      ALL,
      NO_CONDITIONS,
    )
    expect(result.firstTestedDate).toBe(TRADING_DATES[SIGNAL_INDEX])
    expect(result.untestedCodes).toEqual([])

    const early = { ...ALL, to: TRADING_DATES[3]! }
    expect(
      runSwingBacktest([stockWithSignal([])], shortSettings, early, NO_CONDITIONS),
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
  const { buyAndHold } = runSwingBacktest([data], shortSettings, ALL, NO_CONDITIONS)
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
    expect(backtestStock(data, filtered, ALL, conditions).trades).toHaveLength(count)
  })

  it('ignores the market of the day after the signal', () => {
    const conditions = conditionsOn(day(1), 'bullish')
    expect(backtestStock(stockWithSignal(flatDays(12)), filtered, ALL, conditions).trades).toEqual(
      [],
    )
  })
})
