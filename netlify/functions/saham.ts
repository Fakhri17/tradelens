import { allStocks } from '../../src/config/stocks'
import { flowPeriodSchema } from '../../src/schemas/broker'
import { marketCodeSchema, stockCodeSchema } from '../../src/schemas/market'
import { fetchBrokerSummary } from '../../src/services/providers/indexAlpha'
import { fetchMarketData, fetchQuotes, MarketDataError } from '../../src/services/providers/yahoo'

// The tests type-check this file without the Node types.
declare const process: { env: Record<string, string | undefined> }

const LIST_PATH = '/api/daftar-saham'
const BROKER_PATH = '/api/broker'

const errors = {
  INVALID_CODE: { status: 400, message: 'Kode saham harus 4 huruf, contohnya BBCA.' },
  NOT_FOUND: { status: 404, message: 'Data saham ini tidak ditemukan. Periksa lagi kodenya.' },
  NOT_TRADED: {
    status: 404,
    message: 'Saham ini sudah lebih dari 2 tahun tidak diperdagangkan, jadi belum ada grafiknya.',
  },
  RATE_LIMITED: {
    status: 503,
    message: 'Sumber data sedang membatasi permintaan. Tunggu beberapa menit, lalu coba lagi.',
  },
  TIMEOUT: { status: 504, message: 'Sumber data terlalu lama merespons. Coba lagi sebentar lagi.' },
  UPSTREAM_ERROR: {
    status: 502,
    message: 'Sumber data sedang bermasalah. Coba lagi beberapa menit lagi.',
  },
  INVALID_PERIOD: { status: 400, message: 'Periodenya harus minggu, bulan, atau kuartal.' },
  NOT_CONFIGURED: {
    status: 503,
    message:
      'Data broker belum tersambung. Pasang INDEXALPHA_API_KEY di server dulu, caranya ada di README.',
  },
  KEY_REJECTED: {
    status: 502,
    message: 'IndexAlpha menolak API key di server. Periksa lagi INDEXALPHA_API_KEY.',
  },
  QUOTA_USED: {
    status: 503,
    message: 'Jatah permintaan IndexAlpha sudah habis. Coba lagi besok atau naikkan paketnya.',
  },
}

function respond(body: unknown, status: number, cacheControl: string) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': cacheControl, 'Netlify-Vary': 'query=kode|periode' },
  })
}

function respondError(code: keyof typeof errors) {
  const { status, message } = errors[code]
  return respond({ error: { code, message } }, status, 'no-store')
}

async function respondWith(load: () => Promise<unknown>, sharedSeconds = 0) {
  try {
    const response = respond(await load(), 200, 'public, max-age=300')
    // One copy for all regions, because these answers cost many requests or a part of a quota.
    if (sharedSeconds) {
      response.headers.set('Netlify-CDN-Cache-Control', `public, durable, max-age=${sharedSeconds}`)
    }
    return response
  } catch (error) {
    if (error instanceof MarketDataError) return respondError(error.code)
    console.error(error)
    return respondError('UPSTREAM_ERROR')
  }
}

export default async function handler(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url)
  if (pathname === LIST_PATH) return respondWith(() => fetchQuotes(allStocks.codes), 300)
  if (pathname === BROKER_PATH) {
    const stock = stockCodeSchema.safeParse(searchParams.get('kode'))
    const period = flowPeriodSchema.safeParse(searchParams.get('periode'))
    if (!stock.success) return respondError('INVALID_CODE')
    if (!period.success) return respondError('INVALID_PERIOD')
    return respondWith(
      () => fetchBrokerSummary(stock.data, period.data, process.env.INDEXALPHA_API_KEY),
      3600,
    )
  }

  const code = marketCodeSchema.safeParse(searchParams.get('kode'))
  return code.success ? respondWith(() => fetchMarketData(code.data)) : respondError('INVALID_CODE')
}

export const config = { path: ['/api/saham', LIST_PATH, BROKER_PATH], method: 'GET' }
