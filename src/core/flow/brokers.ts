import { retailBrokers } from '../../config/brokers'
import type { BrokerSummary, FlowPeriod } from '../../schemas/broker'
import { previousTradingDay, toJakartaDate } from '../market/calendar'
import { getLevel, type FlowLevel } from './moneyFlow'

const LEADERS = 3
const PUBLISHED_AT = 'T19:30:00+07:00'

export const periodDays: Record<FlowPeriod, number> = { minggu: 5, bulan: 20, kuartal: 60 }

export const brokerLimits = { clear: 0.1, strong: 0.4 }

export interface BrokerPosition {
  code: string
  netValue: number
  netVolume: number
  averagePrice: number
  isRetail: boolean
}

export interface BrokerAnalysis {
  buyers: BrokerPosition[]
  sellers: BrokerPosition[]
  netTotal: number
  strength: number
  level: FlowLevel
  leaderAverage: number
  retailNetValue: number
}

// The source publishes a trading day in the evening, so until then the day before is the last one.
export function getBrokerRange(period: FlowPeriod, now: number): { from: string; to: string } {
  const today = toJakartaDate(now)
  const isPublished = now >= Date.parse(today + PUBLISHED_AT)
  const to = previousTradingDay(isPublished ? toJakartaDate(now + 86_400_000) : today)
  let from = to
  for (let day = 1; day < periodDays[period]; day++) from = previousTradingDay(from)
  return { from, to }
}

const sumValues = (positions: BrokerPosition[]) =>
  positions.reduce((sum, { netValue }) => sum + Math.abs(netValue), 0)

// Few brokers buying what many others sell is accumulation, the reverse is distribution.
export function analyzeBrokers({ brokers }: BrokerSummary): BrokerAnalysis | null {
  const positions = brokers.map(
    ({ code, buyValue, buyVolume, sellValue, sellVolume }): BrokerPosition => {
      const netValue = buyValue - sellValue
      const [value, volume] = netValue > 0 ? [buyValue, buyVolume] : [sellValue, sellVolume]
      return {
        code,
        netValue,
        netVolume: buyVolume - sellVolume,
        averagePrice: volume ? value / volume : 0,
        isRetail: retailBrokers.codes.includes(code),
      }
    },
  )
  const buyers = positions
    .filter(({ netValue }) => netValue > 0)
    .sort((a, b) => b.netValue - a.netValue)
  const sellers = positions
    .filter(({ netValue }) => netValue < 0)
    .sort((a, b) => a.netValue - b.netValue)
  const netTotal = sumValues(buyers)
  const soldTotal = sumValues(sellers)
  if (!netTotal || !soldTotal) return null

  const strength =
    sumValues(buyers.slice(0, LEADERS)) / netTotal -
    sumValues(sellers.slice(0, LEADERS)) / soldTotal
  const leaders = brokers.filter(({ code }) =>
    buyers.slice(0, LEADERS).some((buyer) => buyer.code === code),
  )
  const boughtValue = leaders.reduce((sum, { buyValue }) => sum + buyValue, 0)
  const boughtVolume = leaders.reduce((sum, { buyVolume }) => sum + buyVolume, 0)
  return {
    buyers,
    sellers,
    netTotal,
    strength,
    level: getLevel(strength, brokerLimits),
    leaderAverage: boughtValue / boughtVolume,
    retailNetValue: positions
      .filter(({ isRetail }) => isRetail)
      .reduce((sum, { netValue }) => sum + netValue, 0),
  }
}
