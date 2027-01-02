import { describe, expect, it } from 'vitest'

import {
  filterStocks,
  matchesText,
  sortStocks,
  summarizeQuote,
  summarizeStock,
  toggleQuickFilter,
  type StockFilters,
  type StockRow,
  type StockSummary,
} from '@/core/screener/stockList'
import { shortSettings, SIGNAL_INDEX, stockWithSignal, TRADING_DATES } from './backtestFixture'

const at = (index: number) => Date.parse(`${TRADING_DATES[index]}T20:00:00+07:00`)

const NO_FILTERS: StockFilters = { text: '', quick: [], sector: '', maxLotPrice: '' }

const row = (
  code: string,
  summary: Partial<StockSummary> | null,
  overrides: Partial<StockRow> = {},
): StockRow => ({
  code,
  sector: null,
  signals: [],
  isLq45: false,
  isFavorite: false,
  summary: summary && {
    ...summarizeStock(stockWithSignal([]), shortSettings.swing, at(SIGNAL_INDEX)),
    ...summary,
  },
  ...overrides,
})

const codes = (rows: StockRow[]) => rows.map(({ code }) => code)

describe('summarizeStock', () => {
  it('describes the last day', () => {
    const summary = summarizeStock(stockWithSignal([]), shortSettings.swing, at(SIGNAL_INDEX))
    expect(summary).toMatchObject({
      price: 1040,
      lotPrice: 104_000,
      relativeVolume: 1.5,
      trend: 'up',
      monthChange: null,
      isStale: false,
    })
    expect(summary.change).toBeCloseTo(1040 / 980 - 1, 9)
  })

  it('compares with 20 trading days earlier once there is enough history', () => {
    const data = stockWithSignal(Array.from({ length: 15 }, () => [1100, 1100, 1100, 1100]))
    const summary = summarizeStock(data, shortSettings.swing, at(SIGNAL_INDEX + 15))
    expect(summary.monthCloses).toHaveLength(21)
    expect(summary.monthChange).toBeCloseTo(0.1, 9)
  })

  it('gives no trend while the averages are still warming up', () => {
    const periods = { ...shortSettings.swing, emaSlow: 4 }
    expect(summarizeStock(stockWithSignal([]), periods, at(SIGNAL_INDEX)).trend).toBeNull()
  })
})

describe('summarizeQuote', () => {
  const quote = {
    code: 'TEST',
    name: 'PT Contoh Tbk',
    date: TRADING_DATES[SIGNAL_INDEX]!,
    isProvisional: false,
    volume: 1000,
    closes: stockWithSignal([]).candles.map(({ close }) => close),
  }

  it('agrees with the daily candles on everything but the volume average', () => {
    const now = at(SIGNAL_INDEX)
    const fromCandles = summarizeStock(stockWithSignal([]), shortSettings.swing, now)
    expect(summarizeQuote(quote, shortSettings.swing, now)).toEqual({
      ...fromCandles,
      name: quote.name,
      relativeVolume: null,
      tradedValue: 1040 * 1000,
    })
  })

  it('marks a stock that no longer trades, and handles a single price', () => {
    const summary = summarizeQuote(
      { ...quote, closes: [50] },
      shortSettings.swing,
      at(SIGNAL_INDEX + 3),
    )
    expect(summary).toMatchObject({ isStale: true, change: null, rsi: null, trend: null })
  })
})

describe('filterStocks', () => {
  const rows = [
    row('AAAA', { change: 0.02, relativeVolume: 2, lotPrice: 50_000, name: 'PT Apel Tbk' }),
    row('BBBB', { change: -0.01, relativeVolume: 2, rsi: 25, trend: 'down' }, { isFavorite: true }),
    row('CCCC', { change: 0.03, relativeVolume: 3, isStale: true }, { sector: 'Energi' }),
    row('DDDD', null, { isFavorite: true }),
    row('EEEE', { change: 0, relativeVolume: 1 }, { signals: ['bpjs'], isLq45: true }),
  ]
  const filter = (filters: Partial<StockFilters>) =>
    codes(filterStocks(rows, { ...NO_FILTERS, ...filters }))

  it.each([
    [{}, ['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE']],
    [{ quick: ['up'] }, ['AAAA']],
    [{ quick: ['down'] }, ['BBBB']],
    [{ quick: ['busy'] }, ['AAAA', 'BBBB']],
    [{ quick: ['uptrend'] }, ['AAAA', 'EEEE']],
    [{ quick: ['oversold'] }, ['BBBB']],
    [{ quick: ['signal'] }, ['EEEE']],
    [{ quick: ['favorite'] }, ['BBBB', 'DDDD']],
    [{ quick: ['lq45'] }, ['EEEE']],
    [{ quick: ['busy', 'favorite'] }, ['BBBB']],
    [{ text: ' apel ' }, ['AAAA']],
    [{ text: 'cc' }, ['CCCC']],
    [{ sector: 'Energi' }, ['CCCC']],
    [{ maxLotPrice: 100_000 }, ['AAAA']],
  ] satisfies [Partial<StockFilters>, string[]][])('%j leaves %j', (filters, expected) => {
    expect(filter(filters)).toEqual(expected)
  })

  it('finds Telkom by the name people use', () => {
    const name = 'Perusahaan Perseroan (Persero) PT Telekomunikasi Indonesia Tbk'
    expect(matchesText('telkom', 'TLKM', name)).toBe(true)
    expect(matchesText('telekom', 'TLKM', name)).toBe(true)
    expect(matchesText('telkom', 'EXCL', 'PT XL Axiata Tbk')).toBe(false)
  })

  it('never combines rising with falling', () => {
    expect(toggleQuickFilter(['busy', 'up'], 'down')).toEqual(['busy', 'down'])
    expect(toggleQuickFilter(['busy', 'down'], 'down')).toEqual(['busy'])
  })
})

it('sorts stocks without a value last, then by code', () => {
  const rows = [
    row('DDDD', null),
    row('CCCC', { change: -0.02, price: 50 }),
    row('BBBB', { change: 0.01, price: 900 }),
    row('AAAA', null),
  ]
  expect(codes(sortStocks(rows, 'rise'))).toEqual(['BBBB', 'CCCC', 'AAAA', 'DDDD'])
  expect(codes(sortStocks(rows, 'fall'))).toEqual(['CCCC', 'BBBB', 'AAAA', 'DDDD'])
  expect(codes(sortStocks(rows, 'cheap'))).toEqual(['CCCC', 'BBBB', 'AAAA', 'DDDD'])
  expect(codes(sortStocks(rows, 'code'))).toEqual(['AAAA', 'BBBB', 'CCCC', 'DDDD'])
})

it('sorts stocks with an old price last, except by code', () => {
  const rows = [
    row('AAAA', { change: 0.2, isStale: true }),
    row('BBBB', { change: -0.1 }),
    row('CCCC', { change: 0.1 }),
  ]
  expect(codes(sortStocks(rows, 'rise'))).toEqual(['CCCC', 'BBBB', 'AAAA'])
  expect(codes(sortStocks(rows, 'code'))).toEqual(['AAAA', 'BBBB', 'CCCC'])
})

it('puts the typed code above stocks that only match by name', () => {
  const rows = [row('AADI', { price: 9 }), row('ANDA', { price: 50 }), row('BBBB', null)]
  expect(codes(sortStocks(rows, 'cheap', ' anda'))).toEqual(['ANDA', 'AADI', 'BBBB'])
  expect(codes(sortStocks(rows, 'cheap', ' '))).toEqual(['AADI', 'ANDA', 'BBBB'])
})
