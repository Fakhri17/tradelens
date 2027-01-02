import { z } from 'zod'

import { generalSchema, riskSchema } from './settings'

const priceMessage = 'Isi harga lebih dari 0.'
const price = z.number(priceMessage).positive(priceMessage)
const cashMessage = 'Isi 0 atau lebih.'

export const lotInputSchema = z
  .object({
    ...riskSchema.shape,
    ...generalSchema.pick({ buyFeePercent: true, sellFeePercent: true, slippageTicks: true }).shape,
    cashMillion: z.number(cashMessage).nonnegative(cashMessage),
    entry: price,
    // Null for a strategy without a stop, which uses the gap scenario instead.
    stop: price.nullable(),
    target: price.nullable(),
  })
  .refine(({ entry, stop }) => stop === null || stop < entry, {
    path: ['stop'],
    message: 'Batas rugi harus di bawah harga beli.',
  })
  .refine(({ entry, target }) => target === null || target > entry, {
    path: ['target'],
    message: 'Target jual harus di atas harga beli.',
  })

export type LotInput = z.infer<typeof lotInputSchema>
