import type { Candle, MarketData } from '../../schemas/market'
import { getTradingTimes, previousTradingDay, toJakartaDate } from './calendar'

const CACHE_MS = 5 * 60_000

export type DataStatus = 'closing' | 'provisional' | 'delayed' | 'stale'

export function getClosedCandles({ candles, isLastCandleProvisional }: MarketData): Candle[] {
  return isLastCandleProvisional ? candles.slice(0, -1) : candles
}

function getActiveTimes(now: number) {
  const times = getTradingTimes(toJakartaDate(now))
  return times && now >= times.morning.start && now < times.settledAt ? times : null
}

export function getLastSettledDate(now: number): string {
  const today = toJakartaDate(now)
  const settledAt = getTradingTimes(today)?.settledAt
  return settledAt !== undefined && now >= settledAt ? today : previousTradingDay(today)
}

export function isStale(data: MarketData, now: number): boolean {
  const lastSettledDate = getLastSettledDate(now)
  const lastCandleDate = data.candles.at(-1)?.date ?? ''

  const wasTakenBeforeClose = lastCandleDate === lastSettledDate && data.isLastCandleProvisional
  return lastCandleDate < lastSettledDate || wasTakenBeforeClose
}

export function getDataStatus(data: MarketData, now: number, maxDelayMinutes: number): DataStatus {
  if (isStale(data, now)) return 'stale'

  const active = getActiveTimes(now)
  if (!active) return 'closing'

  const session = now >= active.afternoon.start ? active.afternoon : active.morning
  const delay = Math.min(now, session.end) - Math.max(Date.parse(data.marketTime), session.start)
  if (delay > maxDelayMinutes * 60_000) return 'delayed'
  return data.candles.at(-1)?.date === toJakartaDate(now) ? 'provisional' : 'closing'
}

export function isCacheFresh(data: MarketData, now: number): boolean {
  if (Math.abs(now - Date.parse(data.fetchedAt)) < CACHE_MS) return true
  return !getActiveTimes(now) && !isStale(data, now)
}
