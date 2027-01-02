import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { database } from '@/lib/indexeddb/database'
import { readWatchlist } from '@/repositories/watchlistRepository'
import { useMarketStore } from '@/stores/market'
import { useScreenerStore } from '@/stores/screener'
import { useWatchlistStore } from '@/stores/watchlist'
import { stockWithSignal } from './backtestFixture'

const CODES = ['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'FFFF', 'GGGG']

const fetchMock = vi.fn<typeof fetch>()
const codeOf = (input: Parameters<typeof fetch>[0]) => String(input).split('=')[1]!
const respond = async (input: Parameters<typeof fetch>[0]) =>
  Response.json(stockWithSignal([], { code: codeOf(input) }))
const failFor = (failing: string[]) =>
  fetchMock.mockImplementation(async (input) => {
    if (failing.includes(codeOf(input))) throw new Error('offline')
    return respond(input)
  })

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(respond)
  await Promise.all([database.marketData.clear(), database.watchlist.clear()])
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe('scan', () => {
  it('loads the index and every stock, at most five at once', async () => {
    let active = 0
    let peak = 0
    fetchMock.mockImplementation(async (input) => {
      peak = Math.max(peak, ++active)
      await new Promise((resolve) => setTimeout(resolve, 1))
      active--
      return respond(input)
    })
    const store = useScreenerStore()
    await store.scan(CODES)
    expect(peak).toBe(5)
    expect([...store.stocks.keys()].sort()).toEqual(CODES)
    expect(useMarketStore().index?.code).toBe('COMPOSITE')
    expect(store.progress).toBeNull()
  })

  it('shows each price as soon as it arrives', async () => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    fetchMock.mockImplementation(async (input) => {
      if (codeOf(input) === 'GGGG') await held
      return respond(input)
    })
    const store = useScreenerStore()
    const pending = store.scan(CODES)
    await vi.waitFor(() => expect([...store.stocks.keys()].sort()).toEqual(CODES.slice(0, -1)))
    expect(store.progress).toEqual({ done: 6, total: 7 })
    expect(store.hasScanned(CODES)).toBe(false)
    release()
    await pending
    expect(store.hasScanned(CODES)).toBe(true)
  })

  it('uses the cache again, unless asked to refresh', async () => {
    const store = useScreenerStore()
    await store.scan(CODES)
    fetchMock.mockClear()
    await store.scan(CODES)
    expect(fetchMock).not.toHaveBeenCalled()
    await store.scan(CODES, { refresh: true })
    expect(fetchMock).toHaveBeenCalledTimes(CODES.length + 1)
  })

  it('keeps earlier prices of a stock that fails to refresh, and reports it', async () => {
    const store = useScreenerStore()
    await store.scan(['AAAA'])
    failFor(['AAAA', 'BBBB', 'COMPOSITE'])
    await store.scan(['AAAA', 'BBBB', 'CCCC'], { refresh: true })
    expect(store.stocks.get('AAAA')?.code).toBe('AAAA')
    expect(store.stocks.get('BBBB')).toBeNull()
    expect(store.stocks.get('CCCC')?.code).toBe('CCCC')
    expect(store.failures.map(({ code }) => code).sort()).toEqual(['AAAA', 'BBBB'])
    expect(useMarketStore()).toMatchObject({ index: { code: 'COMPOSITE' } })
    expect(useMarketStore().indexError).toContain('koneksi')
  })

  it('rates only what was scanned', async () => {
    const store = useScreenerStore()
    await store.scan(['AAAA'])
    expect(store.hasScanned(['AAAA'])).toBe(true)
    expect(store.hasScanned(['AAAA', 'BBBB'])).toBe(false)
    expect(
      store.getRows('swing', ['AAAA', 'BBBB'], Date.now()).map(({ code, data }) => [code, !!data]),
    ).toEqual([
      ['AAAA', true],
      ['BBBB', false],
    ])
  })

  it('keeps nothing from a cancelled scan', async () => {
    const store = useScreenerStore()
    const pending = store.scan(CODES)
    store.cancel()
    await pending
    expect(store.stocks.size).toBe(0)
    expect(store.progress).toBeNull()
  })
})

describe('loadQuotes', () => {
  const quote = {
    code: 'AAAA',
    name: 'PT Contoh Tbk',
    date: '2026-12-30',
    isProvisional: false,
    volume: 1000,
    closes: [100, 105],
  }

  it('keeps the last list when a refresh fails', async () => {
    const store = useScreenerStore()
    fetchMock.mockResolvedValue(Response.json([quote]))
    await store.loadQuotes()
    expect(store.quotes.get('AAAA')).toEqual(quote)
    expect(store.quotesError).toBeNull()

    fetchMock.mockRejectedValue(new Error('offline'))
    await store.loadQuotes({ refresh: true })
    expect(fetchMock.mock.lastCall?.[1]?.cache).toBe('reload')
    expect(store.quotes.size).toBe(1)
    expect(store.quotesError).toBeTruthy()
    expect(store.areQuotesLoading).toBe(false)
  })
})

describe('watchlist', () => {
  it('remembers added stocks and forgets removed ones', async () => {
    const store = useWatchlistStore()
    await store.load()
    await store.toggle('BBCA')
    await store.toggle('TLKM')
    await store.toggle('BBCA')
    expect(store.codes).toEqual(['TLKM'])
    expect(await readWatchlist()).toEqual(['TLKM'])
  })

  it('skips damaged entries and survives blocked storage', async () => {
    await database.watchlist.bulkPut([{ code: 'rusak!' }, { code: 'BBCA' }])
    expect(await readWatchlist()).toEqual(['BBCA'])

    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(database.watchlist, 'toArray').mockRejectedValue(new Error('blocked'))
    vi.spyOn(database.watchlist, 'put').mockRejectedValue(new Error('full'))
    const store = useWatchlistStore()
    await store.load()
    await store.toggle('TLKM')
    expect(store.codes).toEqual(['TLKM'])
    expect(store.error).toContain('tidak bisa disimpan')
  })
})
