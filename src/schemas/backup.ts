import { z } from 'zod'

import { backtestRecordSchema } from './backtest'
import { journalEntrySchema } from './journal'
import { noteSchema, stockCodeSchema } from './market'
import { settingsSchema } from './settings'

export const backupSchema = z.object({
  app: z.literal('tradelens'),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  settings: settingsSchema,
  watchlist: z.array(stockCodeSchema),
  notes: z.record(stockCodeSchema, noteSchema).default({}),
  journal: z.array(journalEntrySchema),
  backtests: z.array(backtestRecordSchema),
})

export type Backup = z.infer<typeof backupSchema>
