import { marketCodeSchema } from '../../src/schemas/market'
import { fetchMarketData, MarketDataError } from '../../src/services/providers/yahoo'

const errors = {
  INVALID_CODE: { status: 400, message: 'Kode saham harus 4 huruf, contohnya BBCA.' },
  NOT_FOUND: { status: 404, message: 'Data saham ini tidak ditemukan. Periksa lagi kodenya.' },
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

export default async function handler(request: Request): Promise<Response> {
  const code = marketCodeSchema.safeParse(new URL(request.url).searchParams.get('kode'))
  if (!code.success) return respondError('INVALID_CODE')

  try {
    return respond(await fetchMarketData(code.data), 200, 'public, max-age=300')
  } catch (error) {
    if (error instanceof MarketDataError) return respondError(error.code)
    console.error(error)
    return respondError('UPSTREAM_ERROR')
  }
}

export const config = { path: '/api/saham', method: 'GET' }
