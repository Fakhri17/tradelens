import { z } from 'zod'

import { settingsSchema } from './settings'
import { strategyNameSchema } from './strategy'

const metricsSchema = z.object({
  trades: z.number(),
  wins: z.number(),
  losses: z.number(),
  breakeven: z.number(),
  winRate: z.number().nullable(),
  grossProfit: z.number(),
  costs: z.number(),
  netProfit: z.number(),
  capital: z.number(),
  netReturn: z.number().nullable(),
  averageWin: z.number().nullable(),
  averageLoss: z.number().nullable(),
  expectancy: z.number().nullable(),
  profitFactor: z.number().nullable(),
  payoffRatio: z.number().nullable(),
  maxDrawdown: z.number(),
  maxDrawdownRatio: z.number().nullable(),
  averageDays: z.number().nullable(),
  longestWinStreak: z.number(),
  longestLossStreak: z.number(),
  exposure: z.number().nullable(),
})

export const backtestRecordSchema = z.object({
  id: z.number().optional(),
  strategy: strategyNameSchema,
  scope: z.string(),
  testedAt: z.iso.datetime(),
  splitDate: z.iso.date(),
  lastDate: z.iso.date(),
  settings: settingsSchema,
  inSample: metricsSchema,
  outOfSample: metricsSchema,
})

export type Metrics = z.infer<typeof metricsSchema>
export type BacktestRecord = z.infer<typeof backtestRecordSchema>
