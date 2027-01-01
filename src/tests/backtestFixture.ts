import type { Position } from '@/core/backtest/execution'
import { isTradingDay } from '@/core/market/calendar'
import type { MarketConditions } from '@/core/market/condition'
import type { Candle, MarketData } from '@/schemas/market'
import { settingsSchema, type Settings } from '@/schemas/settings'

type Prices = [open: number, high: number, low: number, close: number, volume?: number]

export const TRADING_DATES = Array.from({ length: 60 }, (_, index) =>
  new Date(Date.UTC(2026, 10, 2 + index)).toISOString().slice(0, 10),
).filter(isTradingDay)

export const NO_CONDITIONS: MarketConditions = new Map()

// Short periods, so nine candles are enough for a signal.
export const shortSettings: Settings = settingsSchema.parse({
  swing: { emaFast: 2, emaSlow: 3, rsiPeriod: 2, atrPeriod: 2, volumePeriod: 2 },
  bpjs: { emaPeriod: 2, volumePeriod: 2 },
  bsjp: { emaPeriod: 2, volumePeriod: 2 },
})

const quiet: Prices = [1000, 1000, 1000, 1000, 20_000_000]

// The last of these candles carries a signal: close 1040, ATR 35.
const beforeEntry: Prices[] = [
  ...Array.from({ length: 7 }, () => quiet),
  [980, 980, 980, 980, 20_000_000],
  [1040, 1040, 1040, 1040, 30_000_000],
]

export const SIGNAL_INDEX = beforeEntry.length - 1

// Same length, but the last candle closes near its high on twice the volume: a BPJS and BSJP signal.
const beforeBpjsEntry: Prices[] = [
  ...Array.from({ length: 8 }, () => quiet),
  [1000, 1050, 990, 1040, 40_000_000],
]

export const stockWithSignal = (
  afterSignal: (Prices | null)[],
  overrides: Partial<MarketData> = {},
) => buildStock([...beforeEntry, ...afterSignal], overrides)

export const stockWithBpjsSignal = (
  afterSignal: (Prices | null)[],
  overrides: Partial<MarketData> = {},
) => buildStock([...beforeBpjsEntry, ...afterSignal], overrides)

function buildStock(history: (Prices | null)[], overrides: Partial<MarketData> = {}): MarketData {
  const candles = history.flatMap((prices, index): Candle[] => {
    if (!prices) return []
    const [open, high, low, close, volume = 1_000_000] = prices
    return [{ date: TRADING_DATES[index]!, open, high, low, close, adjClose: close, volume }]
  })
  return {
    code: 'TEST',
    name: 'PT Contoh Tbk',
    source: 'Test',
    marketTime: '2026-12-30T09:14:00.000Z',
    fetchedAt: new Date().toISOString(),
    isLastCandleProvisional: false,
    skippedCandles: 0,
    candles,
    corporateActions: [],
    ...overrides,
  }
}

export function position(netProfit: number, overrides: Partial<Position> = {}): Position {
  const exitDate = overrides.exitDate ?? '2026-11-03'
  return {
    code: 'TEST',
    entryDate: exitDate,
    exitDate,
    days: 1,
    grossProfit: netProfit + 10,
    costs: 10,
    netProfit,
    netReturn: netProfit / 1000,
    marks: [{ date: exitDate, profit: netProfit }],
    ...overrides,
  }
}
