import type { z } from 'zod'

import { brokerSummarySchema, type FlowPeriod } from '@/schemas/broker'
import {
  apiErrorSchema,
  marketDataSchema,
  quoteListSchema,
  type MarketData,
} from '@/schemas/market'

const TIMEOUT_MS = 20_000

const pendingRequests = new Map<string, Promise<MarketData>>()

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  let response: Response
  let body: unknown
  try {
    response = await fetch(path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
    body = await response.json()
  } catch {
    throw new Error('Tidak bisa mengambil data. Periksa koneksi internet, lalu coba lagi.')
  }

  if (!response.ok) {
    const failure = apiErrorSchema.safeParse(body)
    throw new Error(
      failure.success ? failure.data.error.message : 'Server sedang bermasalah. Coba lagi nanti.',
    )
  }

  const result = schema.safeParse(body)
  if (!result.success) {
    throw new Error('Data yang diterima tidak lengkap atau rusak, jadi tidak ditampilkan.')
  }
  return result.data
}

export function getMarketData(code: string): Promise<MarketData> {
  const pending = pendingRequests.get(code)
  if (pending) return pending

  const loading = request(`/api/saham?kode=${encodeURIComponent(code)}`, marketDataSchema).finally(
    () => pendingRequests.delete(code),
  )
  pendingRequests.set(code, loading)
  return loading
}

export const getBrokerSummary = (code: string, period: FlowPeriod) =>
  request(`/api/broker?kode=${encodeURIComponent(code)}&periode=${period}`, brokerSummarySchema)

export const getQuotes = ({ refresh = false } = {}) =>
  request('/api/daftar-saham', quoteListSchema, { cache: refresh ? 'reload' : 'default' })
