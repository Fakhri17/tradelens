import { database } from '@/lib/indexeddb/database'
import { brokerSummarySchema, type BrokerSummary, type FlowPeriod } from '@/schemas/broker'
import { getBrokerSummary } from '@/services/api/marketApi'

export const brokerKey = (code: string, period: FlowPeriod) => `${code}-${period}`

export async function readBrokerSummaries(): Promise<BrokerSummary[]> {
  try {
    const stored = await database.brokers.toArray()
    return stored.flatMap((row) => brokerSummarySchema.safeParse(row).data ?? [])
  } catch (error) {
    console.warn('Broker summaries could not be read', error)
    return []
  }
}

export async function loadBrokerSummary(code: string, period: FlowPeriod): Promise<BrokerSummary> {
  const summary = await getBrokerSummary(code, period)
  try {
    await database.brokers.put({ ...summary, id: brokerKey(code, period) })
  } catch (error) {
    console.warn('Broker summary could not be stored', error)
  }
  return summary
}
