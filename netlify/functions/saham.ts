import { allStocks } from '../../src/config/stocks'
import { marketCodeSchema } from '../../src/schemas/market'
import { fetchMarketData, fetchQuotes, MarketDataError } from '../../src/services/providers/yahoo'

const LIST_PATH = '/api/daftar-saham'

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
}

function respond(body: unknown, status: number, cacheControl: string) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': cacheControl, 'Netlify-Vary': 'query=kode' },
  })
}

function respondError(code: keyof typeof errors) {
  const { status, message } = errors[code]
  return respond({ error: { code, message } }, status, 'no-store')
}

async function respondWith(load: () => Promise<unknown>) {
  try {
    return respond(await load(), 200, 'public, max-age=300')
  } catch (error) {
    if (error instanceof MarketDataError) return respondError(error.code)
    console.error(error)
    return respondError('UPSTREAM_ERROR')
  }
}

export default async function handler(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url)
  if (pathname === LIST_PATH) {
    const response = await respondWith(() => fetchQuotes(allStocks.codes))
    // One copy for all regions, because the list costs dozens of requests to the source.
    if (response.ok) {
      response.headers.set('Netlify-CDN-Cache-Control', 'public, durable, max-age=300')
    }
    return response
  }

  const code = marketCodeSchema.safeParse(searchParams.get('kode'))
  return code.success ? respondWith(() => fetchMarketData(code.data)) : respondError('INVALID_CODE')
}

export const config = { path: ['/api/saham', LIST_PATH], method: 'GET' }
