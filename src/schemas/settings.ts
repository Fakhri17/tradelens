import { z } from 'zod'

function integer(min: number, max: number, initial: number) {
  const message = `Isi angka bulat dari ${min} sampai ${max}.`
  return z.number(message).int(message).min(min, message).max(max, message).default(initial)
}

function decimal(min: number, max: number, initial: number) {
  const format = (value: number) => value.toLocaleString('id-ID')
  const message = `Isi angka dari ${format(min)} sampai ${format(max)}.`
  return z.number(message).min(min, message).max(max, message).default(initial)
}

export const settingsSchema = z.object({
  general: z
    .object({
      minAverageValueBillion: decimal(0, 10_000, 10),
      maxDelayMinutes: integer(1, 120, 15),
      buyFeePercent: decimal(0, 5, 0.15),
      sellFeePercent: decimal(0, 5, 0.25),
      slippageTicks: integer(0, 10, 1),
    })
    .prefault({}),
  swing: z
    .object({
      emaFast: integer(2, 149, 20),
      // Signals need three times the slowest period, and the data source provides about 470 candles.
      emaSlow: integer(3, 150, 50),
      rsiPeriod: integer(2, 100, 14),
      rsiLevel: decimal(1, 99, 45),
      atrPeriod: integer(2, 100, 14),
      volumePeriod: integer(2, 100, 20),
      volumeMultiplier: decimal(0.1, 10, 1),
      stopAtrMultiplier: decimal(0.5, 10, 1.5),
      riskReward: decimal(0.5, 10, 1.5),
      maxHoldingDays: integer(2, 60, 10),
    })
    .refine(({ emaFast, emaSlow }) => emaFast < emaSlow, {
      path: ['emaFast'],
      message: 'Periode EMA cepat harus lebih kecil dari EMA lambat.',
    })
    .prefault({}),
  backtest: z
    .object({
      capitalPerStockMillion: decimal(1, 100_000, 10),
      maxDrawdownPercent: decimal(1, 100, 20),
    })
    .prefault({}),
})

export type Settings = z.infer<typeof settingsSchema>

export const defaultSettings: Settings = settingsSchema.parse({})
