import { z } from 'zod'

export const strategyNameSchema = z.enum(['swing', 'bpjs', 'bsjp'])

export type StrategyName = z.infer<typeof strategyNameSchema>
