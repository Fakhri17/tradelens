import { z } from 'zod'

import { INDEX_CODE } from '../config/stocks'

export const stockCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{4}$/, 'Isi 4 huruf, contohnya BBRI.')

export const noteSchema = z.string().trim().max(80, 'Paling panjang 80 huruf.')

export const marketCodeSchema = z.literal(INDEX_CODE).or(stockCodeSchema)

const priceSchema = z.number().positive()

export const candleSchema = z
  .object({
    date: z.iso.date(),
    open: priceSchema,
    high: priceSchema,
    low: priceSchema,
    close: priceSchema,
    adjClose: priceSchema.nullable(),
    volume: z.number().nonnegative(),
  })
  .refine(
    ({ open, high, low, close }) => high >= Math.max(open, close) && low <= Math.min(open, close),
  )

const corporateActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('dividend'), date: z.iso.date(), amount: z.number().positive() }),
  z.object({
    type: z.literal('split'),
    date: z.iso.date(),
    numerator: z.number().positive(),
    denominator: z.number().positive(),
  }),
])

export const marketDataSchema = z.object({
  code: marketCodeSchema,
  name: z.string(),
  source: z.string(),
  marketTime: z.iso.datetime(),
  fetchedAt: z.iso.datetime(),
  isLastCandleProvisional: z.boolean(),
  skippedCandles: z.number().int().nonnegative(),
  candles: z.array(candleSchema).min(1),
  corporateActions: z.array(corporateActionSchema),
})

// One line of the full stock list: enough for a price and a trend, without the daily candles.
export const quoteSchema = z.object({
  code: stockCodeSchema,
  name: z.string(),
  date: z.iso.date(),
  isProvisional: z.boolean(),
  volume: z.number().nonnegative(),
  closes: z.array(priceSchema).min(1),
})

export const quoteListSchema = z.array(quoteSchema).min(1)

export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})

export type Candle = z.infer<typeof candleSchema>
export type CorporateAction = z.infer<typeof corporateActionSchema>
export type MarketData = z.infer<typeof marketDataSchema>
export type Quote = z.infer<typeof quoteSchema>
