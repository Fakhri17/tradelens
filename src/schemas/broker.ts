import { z } from 'zod'

import { stockCodeSchema } from './market'

export const flowPeriodSchema = z.enum(['minggu', 'bulan', 'kuartal'])

export const brokerTradeSchema = z.object({
  code: z.string().min(1),
  buyValue: z.number().nonnegative(),
  buyVolume: z.number().nonnegative(),
  sellValue: z.number().nonnegative(),
  sellVolume: z.number().nonnegative(),
})

export const brokerSummarySchema = z.object({
  code: stockCodeSchema,
  period: flowPeriodSchema,
  from: z.iso.date(),
  to: z.iso.date(),
  source: z.string(),
  brokers: z.array(brokerTradeSchema),
})

export type FlowPeriod = z.infer<typeof flowPeriodSchema>
export type BrokerTrade = z.infer<typeof brokerTradeSchema>
export type BrokerSummary = z.infer<typeof brokerSummarySchema>
