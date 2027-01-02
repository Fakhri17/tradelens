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

export const generalSchema = z.object({
  minAverageValueBillion: decimal(0, 10_000, 10),
  maxDelayMinutes: integer(1, 120, 15),
  buyFeePercent: decimal(0, 5, 0.15),
  sellFeePercent: decimal(0, 5, 0.25),
  slippageTicks: integer(0, 10, 1),
  rejectBearishMarket: z.boolean().default(false),
})

// Apart from the general settings, because these never change a backtest.
export const riskSchema = z.object({
  capitalMillion: decimal(0.1, 1_000_000, 10),
  riskPercent: decimal(0.1, 10, 1),
  maxAllocationPercent: decimal(1, 100, 25),
  // In the LQ45 backtest, 99% of the overnight gaps of BSJP trades were better than -5.9%.
  gapScenarioPercent: decimal(0.5, 35, 6),
})

export const settingsSchema = z.object({
  general: generalSchema.prefault({}),
  risk: riskSchema.prefault({}),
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
      message: 'Rata-rata jangka pendek harus lebih kecil dari jangka panjang.',
    })
    .prefault({}),
  bpjs: z
    .object({
      emaPeriod: integer(2, 150, 20),
      volumePeriod: integer(2, 100, 20),
      volumeMultiplier: decimal(0.1, 10, 1.5),
      minRangePositionPercent: decimal(0, 100, 75),
      maxGapPercent: decimal(0, 35, 2),
      stopPercent: decimal(0.5, 30, 2),
      targetPercent: decimal(0.5, 30, 3),
    })
    .prefault({}),
  bsjp: z
    .object({
      minutesBeforeClose: integer(5, 90, 30),
      emaPeriod: integer(2, 150, 20),
      volumePeriod: integer(2, 100, 20),
      volumeMultiplier: decimal(0.1, 10, 1.5),
      minRangePositionPercent: decimal(0, 100, 75),
      rejectUpperLimit: z.boolean().default(true),
    })
    .prefault({}),
  backtest: z
    .object({
      capitalPerStockMillion: decimal(1, 100_000, 10),
      maxDrawdownPercent: decimal(1, 100, 20),
    })
    .prefault({}),
  ranking: z
    .object({
      trend: decimal(0, 100, 25),
      momentum: decimal(0, 100, 20),
      volume: decimal(0, 100, 20),
      liquidity: decimal(0, 100, 10),
      market: decimal(0, 100, 10),
      signal: decimal(0, 100, 15),
    })
    .refine((weights) => Object.values(weights).some((weight) => weight > 0), {
      path: ['trend'],
      message: 'Minimal satu bobot harus lebih dari 0.',
    })
    .prefault({}),
})

export type Settings = z.infer<typeof settingsSchema>

export const defaultSettings: Settings = settingsSchema.parse({})
