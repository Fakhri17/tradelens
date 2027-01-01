import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { getMarketData } from '@/services/api/marketApi'
import { normalizeChart } from '@/services/providers/yahoo'
import { useMarketStore } from '@/stores/market'
import { chartPayload, validRow } from './yahooFixture'

const fetchMock = vi.fn<typeof fetch>()
const marketData = (code: string) =>
  normalizeChart(chartPayload([validRow], { symbol: `${code}.JK` }), code)

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

it('shares one request between simultaneous callers, then asks again', async () => {
  fetchMock.mockImplementation(async () => Response.json(marketData('BBCA')))
  await Promise.all([getMarketData('BBCA'), getMarketData('BBCA')])
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await getMarketData('BBCA')
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it('rejects a response that does not match the schema', async () => {
  fetchMock.mockResolvedValue(Response.json({ code: 'BBCA', candles: [] }))
  await expect(getMarketData('BBCA')).rejects.toThrow('tidak lengkap')
})

it('ignores a slow response for a stock the user already left', async () => {
  let finishFirst: (response: Response) => void = () => {}
  fetchMock
    .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
    .mockResolvedValueOnce(Response.json(marketData('BBRI')))
  const store = useMarketStore()
  const first = store.load('BBCA')
  await store.load('BBRI')
  finishFirst(Response.json(marketData('BBCA')))
  await first
  expect(store.data?.code).toBe('BBRI')
  expect(store.isLoading).toBe(false)
})

it('keeps shown data when a refresh fails and reports why', async () => {
  const error = { code: 'RATE_LIMITED', message: 'Sumber data sibuk.' }
  fetchMock
    .mockResolvedValueOnce(Response.json(marketData('BBCA')))
    .mockResolvedValueOnce(Response.json({ error }, { status: 503 }))
  const store = useMarketStore()
  await store.load('BBCA')
  await store.load('BBCA')
  expect(store.data?.code).toBe('BBCA')
  expect(store.error).toBe('Sumber data sibuk.')
})
