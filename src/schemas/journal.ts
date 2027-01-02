import { z } from 'zod'

import { stockCodeSchema } from './market'
import { strategyNameSchema } from './strategy'

const priceMessage = 'Isi harga lebih dari 0.'
const feeMessage = 'Isi biaya dalam rupiah, atau 0 kalau tidak ada.'
const lotMessage = 'Isi jumlah lot, angka bulat mulai dari 1.'

const price = z.number(priceMessage).positive(priceMessage)
const fee = z.number(feeMessage).nonnegative(feeMessage)
// Wall-clock time in Jakarta, as typed by the user.
const time = z.iso.datetime({ local: true, offset: false, message: 'Isi tanggal dan jam.' })
const text = (length: number) => z.string().trim().max(length, `Maksimal ${length} huruf.`)

export const journalEntrySchema = z
  .object({
    id: z.number().int().positive().optional(),
    code: stockCodeSchema,
    strategy: strategyNameSchema,
    lots: z.number(lotMessage).int(lotMessage).positive(lotMessage),
    entryAt: time,
    entryPrice: price,
    buyFee: fee,
    stop: price.nullable(),
    target: price.nullable(),
    // Null while the position is still held.
    exit: z.object({ at: time, price, fee }).nullable(),
    reason: text(500),
    notes: text(2000),
  })
  .refine(({ entryAt, exit }) => !exit || exit.at >= entryAt, {
    path: ['exit', 'at'],
    message: 'Waktu jual tidak boleh sebelum waktu beli.',
  })

export type JournalEntry = z.infer<typeof journalEntrySchema>
