import { z } from 'zod'

import { getBrokerRange } from '../../core/flow/brokers'
import type { BrokerSummary, FlowPeriod } from '../../schemas/broker'
import { MarketDataError } from './yahoo'

const ENDPOINT = 'https://api.indexalpha.id/stocks/broker-summary'
const TIMEOUT_MS = 10_000

const amountSchema = z.number().nonnegative()

const responseSchema = z.object({
  success: z.literal(true),
  data: z.array(
    z.object({
      code: z.string(),
      buy_value: amountSchema,
      buy_volume: amountSchema,
      sell_value: amountSchema,
      sell_volume: amountSchema,
    }),
  ),
})

const statusCodes = {
  401: 'KEY_REJECTED',
  403: 'QUOTA_USED',
  429: 'RATE_LIMITED',
} as const

// One attempt only, because every successful request counts against a small quota.
export async function fetchBrokerSummary(
  code: string,
  period: FlowPeriod,
  apiKey: string | undefined,
  now = Date.now(),
): Promise<BrokerSummary> {
  if (!apiKey) throw new MarketDataError('NOT_CONFIGURED')

  const range = getBrokerRange(period, now)
  const query = new URLSearchParams({ ticker: code, ...range, investor: 'all' })
  let response: Response
  let body: unknown
  try {
    response = await fetch(`${ENDPOINT}?${query}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    body = await response.json().catch(() => null)
  } catch (error) {
    const isTimeout = error instanceof DOMException && error.name === 'TimeoutError'
    throw new MarketDataError(isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR')
  }
  if (!response.ok) {
    throw new MarketDataError(
      statusCodes[response.status as keyof typeof statusCodes] ?? 'UPSTREAM_ERROR',
    )
  }

  const parsed = responseSchema.safeParse(body)
  if (!parsed.success) throw new MarketDataError('UPSTREAM_ERROR')
  return {
    code,
    period,
    ...range,
    source: 'IndexAlpha',
    brokers: parsed.data.data.map((broker) => ({
      code: broker.code,
      buyValue: broker.buy_value,
      buyVolume: broker.buy_volume,
      sellValue: broker.sell_value,
      sellVolume: broker.sell_volume,
    })),
  }
}
