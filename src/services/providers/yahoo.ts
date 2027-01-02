import { z } from 'zod'

import { CLOSE_GRACE_MINUTES } from '../../config/exchange'
import { INDEX_CODE } from '../../config/stocks'
import { toJakartaDate } from '../../core/market/calendar'
import {
  candleSchema,
  quoteSchema,
  type Candle,
  type CorporateAction,
  type MarketData,
  type Quote,
} from '../../schemas/market'

const ATTEMPTS = 3
const TIMEOUT_MS = 5_000
const BACKOFF_MS = 400
const QUOTES_PER_REQUEST = 20
const SIMULTANEOUS_REQUESTS = 6

type MarketDataErrorCode =
  | 'NOT_FOUND'
  | 'NOT_TRADED'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'NOT_CONFIGURED'
  | 'KEY_REJECTED'
  | 'QUOTA_USED'

export class MarketDataError extends Error {
  readonly code: MarketDataErrorCode

  constructor(code: MarketDataErrorCode) {
    super(code)
    this.code = code
  }
}

const seriesSchema = z.array(z.number().nullable()).default([])

const tradingPeriodSchema = z.object({
  regular: z.object({ start: z.number(), end: z.number() }),
})

const chartSchema = z.object({
  chart: z.object({
    result: z
      .tuple([
        z.object({
          meta: z.object({
            symbol: z.string(),
            currency: z.literal('IDR'),
            longName: z.string().optional(),
            regularMarketTime: z.number(),
            currentTradingPeriod: tradingPeriodSchema,
          }),
          timestamp: z.array(z.number()).default([]),
          indicators: z.object({
            quote: z
              .tuple([
                z.object({
                  open: seriesSchema,
                  high: seriesSchema,
                  low: seriesSchema,
                  close: seriesSchema,
                  volume: seriesSchema,
                }),
              ])
              .rest(z.unknown()),
            adjclose: z
              .tuple([z.object({ adjclose: seriesSchema })])
              .rest(z.unknown())
              .optional(),
          }),
          events: z
            .object({
              dividends: z
                .record(z.string(), z.object({ date: z.number(), amount: z.number() }))
                .default({}),
              splits: z
                .record(
                  z.string(),
                  z.object({ date: z.number(), numerator: z.number(), denominator: z.number() }),
                )
                .default({}),
            })
            .default({ dividends: {}, splits: {} }),
        }),
      ])
      .rest(z.unknown()),
  }),
})

const sparkSchema = z.object({ spark: z.object({ result: z.array(z.unknown()) }) })

const sparkStockSchema = z.object({
  symbol: z.string(),
  response: z
    .tuple([
      z.object({
        meta: z.object({
          currency: z.literal('IDR'),
          longName: z.string().optional(),
          regularMarketTime: z.number(),
          regularMarketPrice: z.number(),
          regularMarketVolume: z.number().default(0),
          currentTradingPeriod: tradingPeriodSchema,
        }),
        timestamp: z.array(z.number()).default([]),
        indicators: z.object({
          quote: z.tuple([z.object({ close: seriesSchema })]).rest(z.unknown()),
        }),
      }),
    ])
    .rest(z.unknown()),
})

const toSymbol = (code: string) => (code === INDEX_CODE ? '^JKSE' : `${code}.JK`)

const toDate = (seconds: number) => toJakartaDate(seconds * 1000)

const isProvisional = (date: string, { start, end }: { start: number; end: number }, now: number) =>
  date === toDate(start) && now < end * 1000 + CLOSE_GRACE_MINUTES * 60_000

export function normalizeChart(payload: unknown, code: string, now = Date.now()): MarketData {
  const parsed = chartSchema.safeParse(payload)
  if (!parsed.success) throw new MarketDataError('UPSTREAM_ERROR')

  const { meta, timestamp, indicators, events } = parsed.data.chart.result[0]
  if (meta.symbol !== toSymbol(code)) throw new MarketDataError('UPSTREAM_ERROR')

  const quote = indicators.quote[0]
  const adjClose = indicators.adjclose?.[0].adjclose ?? []
  const candlesByDate = new Map<string, Candle>()
  let skippedCandles = 0

  // After a stock stops trading, Yahoo keeps repeating its old price for every new day.
  const lastTradeDate = toDate(meta.regularMarketTime)
  const rows = timestamp
    .map((seconds, index) => ({ seconds, index }))
    .filter(({ seconds }) => toDate(seconds) <= lastTradeDate)
    .sort((a, b) => a.seconds - b.seconds)
  if (timestamp.length && !rows.length) throw new MarketDataError('NOT_TRADED')

  for (const { seconds, index } of rows) {
    const candle = candleSchema.safeParse({
      date: toDate(seconds),
      open: quote.open[index],
      high: quote.high[index],
      low: quote.low[index],
      close: quote.close[index],
      adjClose: adjClose[index] ?? null,
      volume: quote.volume[index],
    })
    if (candle.success) candlesByDate.set(candle.data.date, candle.data)
    else skippedCandles++
  }

  const candles = [...candlesByDate.values()]
  const lastCandle = candles.at(-1)
  if (!lastCandle) throw new MarketDataError('NOT_FOUND')

  const corporateActions: CorporateAction[] = [
    ...Object.values(events.dividends).map(({ date, amount }) => ({
      type: 'dividend' as const,
      date: toDate(date),
      amount,
    })),
    ...Object.values(events.splits).map(({ date, numerator, denominator }) => ({
      type: 'split' as const,
      date: toDate(date),
      numerator,
      denominator,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  return {
    code,
    name: meta.longName ?? code,
    source: 'Yahoo Finance',
    marketTime: new Date(meta.regularMarketTime * 1000).toISOString(),
    fetchedAt: new Date(now).toISOString(),
    isLastCandleProvisional: isProvisional(lastCandle.date, meta.currentTradingPeriod.regular, now),
    skippedCandles,
    candles,
    corporateActions,
  }
}

export function normalizeQuotes(payload: unknown, now = Date.now()): Quote[] {
  const parsed = sparkSchema.safeParse(payload)
  if (!parsed.success) throw new MarketDataError('UPSTREAM_ERROR')

  return parsed.data.spark.result.flatMap((item) => {
    const stock = sparkStockSchema.safeParse(item)
    if (!stock.success) return []

    const { meta, timestamp, indicators } = stock.data.response[0]
    const code = stock.data.symbol.replace(/\.JK$/, '')
    const date = toDate(meta.regularMarketTime)
    const closes = indicators.quote[0].close.filter(
      (close, index) => close !== null && toDate(timestamp[index] ?? Infinity) <= date,
    )
    const quote = quoteSchema.safeParse({
      code,
      name: meta.longName ?? code,
      date,
      isProvisional: isProvisional(date, meta.currentTradingPeriod.regular, now),
      volume: meta.regularMarketVolume,
      closes: closes.length ? closes : [meta.regularMarketPrice],
    })
    return quote.success ? [quote.data] : []
  })
}

async function requestYahoo(path: string): Promise<unknown> {
  try {
    const response = await fetch(`https://query1.finance.yahoo.com/${path}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.status === 404) throw new MarketDataError('NOT_FOUND')
    if (response.status === 429) throw new MarketDataError('RATE_LIMITED')
    if (!response.ok) throw new MarketDataError('UPSTREAM_ERROR')
    return await response.json()
  } catch (error) {
    if (error instanceof MarketDataError) throw error
    const isTimeout = error instanceof Error && error.name === 'TimeoutError'
    throw new MarketDataError(isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR')
  }
}

async function retry<T>(load: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await load()
    } catch (error) {
      const isFinal =
        error instanceof MarketDataError && ['NOT_FOUND', 'NOT_TRADED'].includes(error.code)
      if (isFinal || attempt === ATTEMPTS) throw error
      await new Promise((resolve) => setTimeout(resolve, BACKOFF_MS * 2 ** (attempt - 1)))
    }
  }
}

export const fetchMarketData = (code: string): Promise<MarketData> =>
  retry(async () =>
    normalizeChart(
      await requestYahoo(
        `v8/finance/chart/${encodeURIComponent(toSymbol(code))}?range=2y&interval=1d&events=div%7Csplit`,
      ),
      code,
    ),
  )

export async function fetchQuotes(codes: string[]): Promise<Quote[]> {
  const symbols = codes.map(toSymbol)
  const quotes: Quote[] = []

  async function loadNext() {
    while (symbols.length) {
      const group = symbols.splice(0, QUOTES_PER_REQUEST).map(encodeURIComponent).join(',')
      const path = `v7/finance/spark?symbols=${group}&range=1y&interval=1d`
      quotes.push(...(await retry(async () => normalizeQuotes(await requestYahoo(path)))))
    }
  }

  await Promise.all(Array.from({ length: SIMULTANEOUS_REQUESTS }, loadNext))
  return quotes
}
