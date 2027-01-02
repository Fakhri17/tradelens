import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  fetchMarketData,
  fetchQuotes,
  normalizeChart,
  normalizeQuotes,
} from '@/services/providers/yahoo'
import { chartPayload, sparkPayload, sparkStock, validRow } from './yahooFixture'

const at = (time: string) => Date.parse(time)

describe('normalizeChart', () => {
  it('keeps traded and adjusted close apart and dates candles in Jakarta time', () => {
    const { candles } = normalizeChart(
      chartPayload([['2026-12-30T00:30:00+07:00', 100, 110, 95, 105, 1000, 98.5]]),
      'TEST',
    )
    expect(candles).toEqual([
      {
        date: '2026-12-30',
        open: 100,
        high: 110,
        low: 95,
        close: 105,
        volume: 1000,
        adjClose: 98.5,
      },
    ])
  })

  it('skips and counts rows with nulls, zero prices, or an impossible range', () => {
    const result = normalizeChart(
      chartPayload([
        ['2026-12-22T09:00:00+07:00', null, null, null, null, null],
        ['2026-12-23T09:00:00+07:00', 100, 110, 95, 105, null],
        ['2026-12-28T09:00:00+07:00', 0, 110, 0, 105, 1000],
        ['2026-12-29T09:00:00+07:00', 100, 102, 95, 105, 1000],
        validRow,
      ]),
      'TEST',
    )
    expect(result.candles.map(({ date }) => date)).toEqual(['2026-12-30'])
    expect(result.skippedCandles).toBe(4)
  })

  it('sorts by time and keeps the newest row for a repeated date', () => {
    const { candles } = normalizeChart(
      chartPayload([
        ['2026-12-30T14:00:00+07:00', 100, 120, 95, 118, 2000],
        validRow,
        ['2026-12-29T09:00:00+07:00', 90, 99, 90, 98, 500],
      ]),
      'TEST',
    )
    expect(candles.map(({ date, close }) => [date, close])).toEqual([
      ['2026-12-29', 98],
      ['2026-12-30', 118],
    ])
  })

  it.each([
    ['2026-12-30T11:00:00+07:00', true],
    ['2026-12-30T16:30:00+07:00', true],
    ['2026-12-30T16:45:00+07:00', false],
    ['2026-12-31T08:00:00+07:00', false],
  ])('at %s marks the last candle provisional: %s', (now, expected) => {
    const result = normalizeChart(chartPayload([validRow]), 'TEST', at(now))
    expect(result.isLastCandleProvisional).toBe(expected)
  })

  it('does not mark an older candle provisional before today has one', () => {
    const result = normalizeChart(
      chartPayload([['2026-12-29T09:00:00+07:00', 90, 99, 90, 98, 500]]),
      'TEST',
      at('2026-12-30T08:00:00+07:00'),
    )
    expect(result.isLastCandleProvisional).toBe(false)
  })

  it('drops the prices Yahoo repeats after the last trade', () => {
    const rows = [
      ['2026-12-28T09:00:00+07:00', 90, 99, 90, 98, 500],
      ['2026-12-29T09:00:00+07:00', 98, 98, 98, 98, 0],
      ['2026-12-30T09:00:00+07:00', 98, 98, 98, 98, 0],
    ] satisfies Parameters<typeof chartPayload>[0]
    const { candles } = normalizeChart(
      chartPayload(rows, { lastTrade: '2026-12-28T16:00:00+07:00' }),
      'TEST',
    )
    expect(candles.map(({ date }) => date)).toEqual(['2026-12-28'])
    expect(() =>
      normalizeChart(chartPayload(rows, { lastTrade: '2024-10-29T16:00:00+07:00' }), 'TEST'),
    ).toThrow('NOT_TRADED')
  })

  it('lists dividends and splits from newest to oldest', () => {
    const events = {
      dividends: { a: { date: at('2025-03-20T09:00:00+07:00') / 1000, amount: 250 } },
      splits: {
        b: { date: at('2025-07-15T09:00:00+07:00') / 1000, numerator: 10, denominator: 1 },
      },
    }
    const { corporateActions } = normalizeChart(chartPayload([validRow], { events }), 'TEST')
    expect(corporateActions).toEqual([
      { type: 'split', date: '2025-07-15', numerator: 10, denominator: 1 },
      { type: 'dividend', date: '2025-03-20', amount: 250 },
    ])
  })

  it.each([
    ['another symbol', chartPayload([validRow], { symbol: 'LAIN.JK' }), 'UPSTREAM_ERROR'],
    ['an unknown shape', { chart: { result: null } }, 'UPSTREAM_ERROR'],
    ['no usable candle', chartPayload([]), 'NOT_FOUND'],
  ])('rejects %s', (_, payload, code) => {
    expect(() => normalizeChart(payload, 'TEST')).toThrow(code)
  })
})

describe('normalizeQuotes', () => {
  const DAYS: [string, number | null][] = [
    ['2026-12-28T09:00:00+07:00', 100],
    ['2026-12-29T09:00:00+07:00', null],
    ['2026-12-30T09:00:00+07:00', 105],
  ]

  it('reads the closes and the day of the last trade', () => {
    const payload = sparkPayload(sparkStock('TEST.JK', DAYS))
    expect(normalizeQuotes(payload, at('2026-12-30T18:00:00+07:00'))).toEqual([
      {
        code: 'TEST',
        name: 'PT Contoh Tbk',
        date: '2026-12-30',
        isProvisional: false,
        volume: 1000,
        closes: [100, 105],
      },
    ])
    expect(normalizeQuotes(payload, at('2026-12-30T11:00:00+07:00'))[0]?.isProvisional).toBe(true)
  })

  it('drops the price Yahoo repeats for a stock that no longer trades', () => {
    const [quote] = normalizeQuotes(
      sparkPayload(sparkStock('TEST.JK', DAYS, { lastTrade: '2026-12-28T16:00:00+07:00' })),
    )
    expect(quote).toMatchObject({ date: '2026-12-28', closes: [100], isProvisional: false })
  })

  it('falls back to the last price for a stock without trades in the whole year', () => {
    const [quote] = normalizeQuotes(
      sparkPayload(sparkStock('TEST.JK', DAYS, { lastTrade: '2024-10-29T16:00:00+07:00' })),
    )
    expect(quote).toMatchObject({ date: '2024-10-29', closes: [105] })
  })

  it('leaves out broken stocks and keeps the rest', () => {
    const quotes = normalizeQuotes(
      sparkPayload(
        sparkStock('MATA.JK', DAYS, { currency: 'USD' }),
        { symbol: 'RUSK.JK' },
        sparkStock('TEST.JK', DAYS),
      ),
    )
    expect(quotes.map(({ code }) => code)).toEqual(['TEST'])
  })

  it('rejects an answer with another shape', () => {
    expect(() => normalizeQuotes({ chart: {} })).toThrow('UPSTREAM_ERROR')
  })
})

describe('fetchMarketData', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  it('retries a temporary failure', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(Response.json(chartPayload([validRow])))
    const request = fetchMarketData('TEST')
    await vi.runAllTimersAsync()
    expect((await request).candles).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['RATE_LIMITED', 3, () => Promise.resolve(new Response('', { status: 429 }))],
    ['UPSTREAM_ERROR', 3, () => Promise.resolve(new Response('<html>'))],
    ['TIMEOUT', 3, () => Promise.reject(new DOMException('', 'TimeoutError'))],
    ['NOT_FOUND', 1, () => Promise.resolve(new Response('', { status: 404 }))],
  ])('fails with %s after %i request(s)', async (code, calls, respond) => {
    fetchMock.mockImplementation(respond)
    const assertion = expect(fetchMarketData('TEST')).rejects.toMatchObject({ code })
    await vi.runAllTimersAsync()
    await assertion
    expect(fetchMock).toHaveBeenCalledTimes(calls)
  })
  it('asks for twenty stocks at a time, and fails as a whole when one group fails', async () => {
    const symbolsOf = (input: Parameters<typeof fetch>[0]) =>
      new URL(String(input)).searchParams.get('symbols')!.split(',')
    fetchMock.mockImplementation(async (input) =>
      Response.json(
        sparkPayload(...symbolsOf(input).map((symbol) => sparkStock(symbol, [[validRow[0], 105]]))),
      ),
    )
    const codes = [...'ABC'].flatMap((first) =>
      [...'ABCDEFGHIJKLMNO'].map((last) => `${first}AA${last}`),
    )
    const request = fetchQuotes(codes)
    await vi.runAllTimersAsync()
    expect((await request).map(({ code }) => code).sort()).toEqual(codes)
    expect(fetchMock.mock.calls.map(([input]) => symbolsOf(input).length)).toEqual([20, 20, 5])

    fetchMock.mockImplementation(async (input) =>
      symbolsOf(input).length === 5
        ? new Response('', { status: 429 })
        : Response.json(sparkPayload()),
    )
    const assertion = expect(fetchQuotes(codes)).rejects.toMatchObject({ code: 'RATE_LIMITED' })
    await vi.runAllTimersAsync()
    await assertion
  })
})
