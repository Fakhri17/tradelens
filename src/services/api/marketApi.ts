import { apiErrorSchema, marketDataSchema, type MarketData } from '@/schemas/market'

const TIMEOUT_MS = 20_000

const pendingRequests = new Map<string, Promise<MarketData>>()

async function requestMarketData(code: string): Promise<MarketData> {
  let response: Response
  let body: unknown
  try {
    response = await fetch(`/api/saham?kode=${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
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

  const result = marketDataSchema.safeParse(body)
  if (!result.success) {
    throw new Error('Data yang diterima tidak lengkap atau rusak, jadi tidak ditampilkan.')
  }
  return result.data
}

export function getMarketData(code: string): Promise<MarketData> {
  const pending = pendingRequests.get(code)
  if (pending) return pending

  const request = requestMarketData(code).finally(() => pendingRequests.delete(code))
  pendingRequests.set(code, request)
  return request
}
