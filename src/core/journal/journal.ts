import { Decimal } from 'decimal.js'

import { SHARES_PER_LOT } from '../../config/exchange'
import { strategyLabels } from '../../config/strategies'
import type { JournalEntry } from '../../schemas/journal'
import { strategyNameSchema } from '../../schemas/strategy'
import { countTradingDays } from '../market/calendar'
import { groupByMonth, summarizeProfits } from '../metrics/metrics'

const toDate = (time: string) => time.slice(0, 10)

export const getCapital = ({ lots, entryPrice, buyFee }: JournalEntry) =>
  new Decimal(entryPrice).times(lots).times(SHARES_PER_LOT).plus(buyFee).toNumber()

export function getResult(entry: JournalEntry) {
  const { lots, entryAt, entryPrice, buyFee, exit } = entry
  if (!exit) return null
  const shares = lots * SHARES_PER_LOT
  const grossProfit = new Decimal(exit.price).minus(entryPrice).times(shares)
  const netProfit = grossProfit.minus(buyFee).minus(exit.fee)
  const exitDate = toDate(exit.at)
  return {
    exitDate,
    grossProfit: grossProfit.toNumber(),
    netProfit: netProfit.toNumber(),
    netReturn: netProfit.div(getCapital(entry)).toNumber(),
    days: 1 + countTradingDays(toDate(entryAt), exitDate),
  }
}

export function summarizeJournal(entries: JournalEntry[]) {
  const closed = entries.flatMap((entry) => {
    const result = getResult(entry)
    return result ? [{ strategy: entry.strategy, ...result }] : []
  })
  const summarize = (results: typeof closed) =>
    summarizeProfits(results.map(({ netProfit }) => netProfit))
  return {
    openCount: entries.length - closed.length,
    total: summarize(closed),
    strategies: strategyNameSchema.options.map((strategy) => ({
      strategy,
      summary: summarize(closed.filter((result) => result.strategy === strategy)),
    })),
    months: groupByMonth(closed),
  }
}

// A spreadsheet would run text that starts with one of these characters as a formula.
const toSafeText = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value)

function toCell(value: string | number | null): string {
  if (typeof value !== 'string') return String(value ?? '')
  return `"${toSafeText(value).replaceAll('"', '""')}"`
}

export function toCsv(entries: JournalEntry[]): string {
  const rows = entries.map((entry) => {
    const { exit } = entry
    const result = getResult(entry)
    return {
      Kode: entry.code,
      Strategi: strategyLabels[entry.strategy].name,
      Status: exit ? 'Sudah dijual' : 'Masih dipegang',
      'Waktu beli (WIB)': entry.entryAt.replace('T', ' '),
      'Harga beli': entry.entryPrice,
      Lot: entry.lots,
      'Fee beli': entry.buyFee,
      Stop: entry.stop,
      Target: entry.target,
      'Waktu jual (WIB)': exit?.at.replace('T', ' ') ?? null,
      'Harga jual': exit?.price ?? null,
      'Fee jual': exit?.fee ?? null,
      Modal: getCapital(entry),
      'Laba kotor': result?.grossProfit ?? null,
      'Laba bersih': result?.netProfit ?? null,
      'Return bersih (%)': result && Number((result.netReturn * 100).toFixed(2)),
      'Lama ditahan (hari bursa)': result?.days ?? null,
      Alasan: entry.reason,
      Catatan: entry.notes,
    }
  })
  const header = Object.keys(rows[0] ?? {})
  return [header, ...rows.map((row) => Object.values(row))]
    .map((cells) => cells.map(toCell).join(','))
    .join('\r\n')
}
