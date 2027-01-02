import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import handler from '../../netlify/functions/saham'
import { allStocks } from '@/config/stocks'
import { marketDataSchema, quoteListSchema } from '@/schemas/market'
import { chartPayload, sparkPayload, sparkStock, validRow } from './yahooFixture'

const fetchMock = vi.fn<typeof fetch>()
const call = (query: string) => handler(new Request(`http://localhost/api/saham${query}`))

beforeEach(() => vi.stubGlobal('fetch', fetchMock))

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

it.each(['', '?kode=', '?kode=BBC', '?kode=BB/A', '?kode=BBCA.JK', '?kode=BBCA%0A..'])(
  'rejects %j without calling the provider',
  async (query) => {
    const response = await call(query)
    expect(response.status).toBe(400)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(fetchMock).not.toHaveBeenCalled()
  },
)

it('returns data the client schema accepts, cacheable for 5 minutes', async () => {
  fetchMock.mockResolvedValue(Response.json(chartPayload([validRow])))
  const response = await call('?kode=test')
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('public, max-age=300')
  expect(marketDataSchema.parse(await response.json()).code).toBe('TEST')
  expect(new URL(String(fetchMock.mock.calls[0]?.[0])).host).toBe('query1.finance.yahoo.com')
})

it('does not cache an unknown stock', async () => {
  fetchMock.mockResolvedValue(new Response('', { status: 404 }))
  const response = await call('?kode=ZZZZ')
  expect(response.status).toBe(404)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
})

it('returns the IHSG index under its BEI code', async () => {
  fetchMock.mockResolvedValue(Response.json(chartPayload([validRow], { symbol: '^JKSE' })))
  const response = await call('?kode=COMPOSITE')
  expect(marketDataSchema.parse(await response.json()).code).toBe('COMPOSITE')
  expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/chart/%5EJKSE?')
})

it('returns every listed stock in one answer', async () => {
  fetchMock.mockImplementation(async (input) => {
    const symbols = new URL(String(input)).searchParams.get('symbols')!.split(',')
    return Response.json(
      sparkPayload(...symbols.map((symbol) => sparkStock(symbol, [[validRow[0], 105]]))),
    )
  })
  const response = await handler(new Request('http://localhost/api/daftar-saham'))
  expect(response.headers.get('Netlify-CDN-Cache-Control')).toContain('max-age=300')
  const quotes = quoteListSchema.parse(await response.json())
  expect(quotes.map(({ code }) => code).sort()).toEqual(allStocks.codes)
})

it('does not cache a failed list', async () => {
  fetchMock.mockResolvedValue(new Response('', { status: 404 }))
  const response = await handler(new Request('http://localhost/api/daftar-saham'))
  expect(response.status).toBe(404)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(response.headers.get('Netlify-CDN-Cache-Control')).toBeNull()
})
