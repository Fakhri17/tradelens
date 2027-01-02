import { SHARES_PER_LOT } from '../../config/exchange'
import type { MarketData, Quote } from '../../schemas/market'
import type { StrategyName } from '../../schemas/strategy'
import { summarizeFlow, type FlowPhase } from '../flow/moneyFlow'
import { computeIndicators, ema, rsi, type IndicatorPeriods } from '../indicators/indicators'
import { getClosedCandles, isDateStale } from '../market/dataStatus'

const MONTH_TRADING_DAYS = 20

export const listLimits = { busyVolume: 1.5, quietVolume: 0.5, oversoldRsi: 30, overboughtRsi: 70 }

export type Trend = 'up' | 'down' | 'flat'

export interface StockSummary {
  name: string
  price: number
  date: string
  lotPrice: number
  change: number | null
  relativeVolume: number | null
  tradedValue: number
  rsi: number | null
  trend: Trend | null
  monthCloses: number[]
  monthChange: number | null
  phase: FlowPhase | null
  isStale: boolean
}

export interface StockRow {
  code: string
  sector: string | null
  summary: StockSummary | null
  signals: StrategyName[]
  isLq45: boolean
  isFavorite: boolean
}

export const quickFilters = [
  'up',
  'down',
  'busy',
  'uptrend',
  'accumulated',
  'oversold',
  'signal',
  'lq45',
  'favorite',
] as const
export type QuickFilter = (typeof quickFilters)[number]

export const stockSorts = ['value', 'rise', 'fall', 'busy', 'cheap', 'code'] as const
export type StockSort = (typeof stockSorts)[number]

export interface StockFilters {
  text: string
  quick: QuickFilter[]
  sector: string
  maxLotPrice: number | ''
}

function getTrend(price: number, emaFast: number, emaSlow: number): Trend {
  if (price > emaFast && emaFast > emaSlow) return 'up'
  if (price < emaFast && emaFast < emaSlow) return 'down'
  return 'flat'
}

export function summarizeQuote(
  { name, date, isProvisional, volume, closes }: Quote,
  periods: IndicatorPeriods,
  now: number,
): StockSummary {
  const price = closes.at(-1)!
  const previousClose = closes.at(-2)
  const emaFast = ema(closes, periods.emaFast).at(-1) ?? null
  const emaSlow = ema(closes, periods.emaSlow).at(-1) ?? null
  const isWarmedUp = closes.length >= 3 * periods.emaSlow
  const monthCloses = closes.slice(-MONTH_TRADING_DAYS - 1)
  return {
    name,
    price,
    date,
    lotPrice: price * SHARES_PER_LOT,
    change: previousClose ? price / previousClose - 1 : null,
    relativeVolume: null,
    tradedValue: price * volume,
    rsi: rsi(closes, periods.rsiPeriod).at(-1) ?? null,
    trend:
      isWarmedUp && emaFast !== null && emaSlow !== null ? getTrend(price, emaFast, emaSlow) : null,
    monthCloses,
    monthChange: monthCloses.length > MONTH_TRADING_DAYS ? price / monthCloses[0]! - 1 : null,
    phase: null,
    isStale: isDateStale(date, isProvisional, now),
  }
}

export function summarizeStock(
  data: MarketData,
  periods: IndicatorPeriods,
  now: number,
): StockSummary {
  const { code, name, candles, isLastCandleProvisional } = data
  const { date, volume } = candles.at(-1)!
  const closes = candles.map(({ close }) => close)
  const quote = { code, name, date, isProvisional: isLastCandleProvisional, volume, closes }
  const { relativeVolume } = computeIndicators(candles, periods).at(-1)!
  return {
    ...summarizeQuote(quote, periods, now),
    relativeVolume,
    phase: summarizeFlow(getClosedCandles(data))?.phase ?? null,
  }
}

// An old price says nothing about how the stock moves now.
const current = ({ summary }: StockRow) => (summary?.isStale ? null : summary)

const matches: Record<QuickFilter, (row: StockRow) => boolean> = {
  up: (row) => (current(row)?.change ?? 0) > 0,
  down: (row) => (current(row)?.change ?? 0) < 0,
  busy: (row) => (current(row)?.relativeVolume ?? 0) >= listLimits.busyVolume,
  uptrend: (row) => current(row)?.trend === 'up',
  accumulated: (row) => current(row)?.phase === 'quietBuying',
  oversold: (row) => (current(row)?.rsi ?? 100) <= listLimits.oversoldRsi,
  signal: ({ signals }) => signals.length > 0,
  lq45: ({ isLq45 }) => isLq45,
  favorite: ({ isFavorite }) => isFavorite,
}

const opposites: Partial<Record<QuickFilter, QuickFilter>> = { up: 'down', down: 'up' }

export const toggleQuickFilter = (selected: QuickFilter[], name: QuickFilter): QuickFilter[] =>
  selected.includes(name)
    ? selected.filter((other) => other !== name)
    : [...selected.filter((other) => other !== opposites[name]), name]

// Telkom's legal name says "Telekomunikasi", which is not what people search for.
export const matchesText = (text: string, code: string, name = '') =>
  `${code} ${name}`
    .toLowerCase()
    .replace('telekomunikasi', 'telekomunikasi telkom')
    .includes(text.trim().toLowerCase())

export function filterStocks(
  rows: StockRow[],
  { text, quick, sector, maxLotPrice }: StockFilters,
): StockRow[] {
  return rows.filter(
    (row) =>
      matchesText(text, row.code, row.summary?.name) &&
      (!sector || row.sector === sector) &&
      (maxLotPrice === '' || (row.summary?.lotPrice ?? Infinity) <= maxLotPrice) &&
      quick.every((name) => matches[name](row)),
  )
}

const sortValues: Record<StockSort, (summary: StockSummary) => number | null> = {
  value: ({ tradedValue }) => tradedValue,
  rise: ({ change }) => change,
  fall: ({ change }) => (change === null ? null : -change),
  busy: ({ relativeVolume }) => relativeVolume,
  cheap: ({ price }) => -price,
  code: () => 0,
}

export function sortStocks(rows: StockRow[], sort: StockSort, text = ''): StockRow[] {
  const typed = text.trim().toUpperCase()
  const isTypedCode = ({ code }: StockRow) => Number(typed !== '' && code.startsWith(typed))
  const valueOf = (row: StockRow) => {
    const summary = current(row)
    return (summary && sortValues[sort](summary)) ?? -Infinity
  }
  return [...rows].sort((a, b) => {
    const [first, second] = [valueOf(a), valueOf(b)]
    return (
      isTypedCode(b) - isTypedCode(a) ||
      (sort === 'code' || first === second ? a.code.localeCompare(b.code) : second - first)
    )
  })
}
