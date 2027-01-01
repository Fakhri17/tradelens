import { z } from 'zod'

import { CLOSE_GRACE_MINUTES } from '../../config/exchange'
import { INDEX_CODE } from '../../config/stocks'
import { toJakartaDate } from '../../core/market/calendar'
import {
  candleSchema,
  type Candle,
  type CorporateAction,
  type MarketData,
} from '../../schemas/market'

const ATTEMPTS = 3
const TIMEOUT_MS = 5_000
const BACKOFF_MS = 400

type MarketDataErrorCode = 'NOT_FOUND' | 'RATE_LIMITED' | 'TIMEOUT' | 'UPSTREAM_ERROR'

export class MarketDataError extends Error {
  readonly code: MarketDataErrorCode

  constructor(code: MarketDataErrorCode) {
    super(code)
    this.code = code
  }
}

const seriesSchema = z.array(z.number().nullable()).default([])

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
            currentTradingPeriod: z.object({
              regular: z.object({ start: z.number(), end: z.number() }),
            }),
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

const toSymbol = (code: string) => (code === INDEX_CODE ? '^JKSE' : `${code}.JK`)

const toDate = (seconds: number) => toJakartaDate(seconds * 1000)

export function normalizeChart(payload: unknown, code: string, now = Date.now()): MarketData {
  const parsed = chartSchema.safeParse(payload)
  if (!parsed.success) throw new MarketDataError('UPSTREAM_ERROR')

  const { meta, timestamp, indicators, events } = parsed.data.chart.result[0]
  if (meta.symbol !== toSymbol(code)) throw new MarketDataError('UPSTREAM_ERROR')

  const quote = indicators.quote[0]
  const adjClose = indicators.adjclose?.[0].adjclose ?? []
  const candlesByDate = new Map<string, Candle>()
  let skippedCandles = 0

  const rows = timestamp
    .map((seconds, index) => ({ seconds, index }))
    .sort((a, b) => a.seconds - b.seconds)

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

  const session = meta.currentTradingPeriod.regular

  return {
    code,
    name: meta.longName ?? code,
    source: 'Yahoo Finance',
    marketTime: new Date(meta.regularMarketTime * 1000).toISOString(),
    fetchedAt: new Date(now).toISOString(),
    isLastCandleProvisional:
      lastCandle.date === toDate(session.start) &&
      now < session.end * 1000 + CLOSE_GRACE_MINUTES * 60_000,
    skippedCandles,
    candles,
    corporateActions,
  }
}

async function requestChart(code: string): Promise<unknown> {
  try {
    const response = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(toSymbol(code))}?range=2y&interval=1d&events=div%7Csplit`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    )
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

export async function fetchMarketData(code: string): Promise<MarketData> {
  for (let attempt = 1; ; attempt++) {
    try {
      return normalizeChart(await requestChart(code), code)
    } catch (error) {
      const isFinal = error instanceof MarketDataError && error.code === 'NOT_FOUND'
      if (isFinal || attempt === ATTEMPTS) throw error
      await new Promise((resolve) => setTimeout(resolve, BACKOFF_MS * 2 ** (attempt - 1)))
    }
  }
}
