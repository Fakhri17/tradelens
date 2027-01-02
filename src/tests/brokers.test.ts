import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import handler from '../../netlify/functions/saham'
import { analyzeBrokers, getBrokerRange } from '@/core/flow/brokers'
import { analyzeStock, getStance, type Check } from '@/core/flow/verdict'
import { database } from '@/lib/indexeddb/database'
import { brokerSummarySchema, type BrokerSummary, type BrokerTrade } from '@/schemas/broker'
import { useBrokerStore } from '@/stores/brokers'
import { useWatchlistStore } from '@/stores/watchlist'
import {
  NO_CONDITIONS,
  shortSettings,
  SIGNAL_INDEX,
  stockWithSignal,
  TRADING_DATES,
} from './backtestFixture'

const SIGNAL_DATE = TRADING_DATES[SIGNAL_INDEX]!
const EVENING = Date.parse(`${SIGNAL_DATE}T20:00:00+07:00`)

const buys = (code: string, value: number, price: number): BrokerTrade => ({
  code,
  buyValue: value,
  buyVolume: value / price,
  sellValue: 0,
  sellVolume: 0,
})
const sells = (code: string, value: number, price: number): BrokerTrade => ({
  code,
  buyValue: 0,
  buyVolume: 0,
  sellValue: value,
  sellVolume: value / price,
})

const summary = (overrides: Partial<BrokerSummary> = {}): BrokerSummary => ({
  code: 'TEST',
  period: 'bulan',
  from: TRADING_DATES[0]!,
  to: SIGNAL_DATE,
  source: 'IndexAlpha',
  brokers: [
    buys('AA', 6000, 1000),
    buys('BB', 2000, 500),
    ...['YP', 'PD', 'EE', 'FF', 'GG', 'HH', 'II', 'JJ'].map((code) => sells(code, 1000, 800)),
  ],
  ...overrides,
})

describe('analyzeBrokers', () => {
  it('reads few buyers against many sellers as accumulation', () => {
    const analysis = analyzeBrokers(summary())!
    expect(analysis.buyers.map(({ code }) => code)).toEqual(['AA', 'BB'])
    expect(analysis.strength).toBeCloseTo(1 - 3 / 8)
    expect(analysis.level).toBe('strongIn')
    expect(analysis.leaderAverage).toBeCloseTo(8000 / 10)
    expect(analysis.retailNetValue).toBe(-2000)
  })

  it('reads the reverse as distribution', () => {
    const reversed = summary().brokers.map((broker) => ({
      ...broker,
      buyValue: broker.sellValue,
      buyVolume: broker.sellVolume,
      sellValue: broker.buyValue,
      sellVolume: broker.buyVolume,
    }))
    expect(analyzeBrokers(summary({ brokers: reversed }))?.level).toBe('strongOut')
  })

  it('has nothing to say without trades', () => {
    expect(analyzeBrokers(summary({ brokers: [] }))).toBeNull()
  })
})

it.each([
  ['before the evening update', '2026-12-30T19:00:00+07:00', '2026-12-29'],
  ['after the evening update', '2026-12-30T20:00:00+07:00', '2026-12-30'],
  ['in the weekend', '2027-01-02T21:00:00+07:00', '2026-12-30'],
])('ends the broker range on the last published day %s', (_, time, to) => {
  expect(getBrokerRange('minggu', Date.parse(time)).to).toBe(to)
})

describe('verdict', () => {
  const checks = (tones: Partial<Record<Check['name'], Check['tone']>>) =>
    Object.entries({ signal: 'good', liquidity: 'good', ...tones }).map(
      ([name, tone]) => ({ name, tone }) as Check,
    )

  it.each([
    ['ready', {}],
    ['ready', { trend: 'caution' }],
    ['wait', { trend: 'bad' }],
    ['wait', { signal: 'caution' }],
    ['avoid', { trend: 'bad', flow: 'bad' }],
    ['avoid', { liquidity: 'bad' }],
  ] as const)('says %s for %j', (stance, tones) => {
    expect(getStance(checks(tones))).toBe(stance)
  })

  const analyze = (brokers: BrokerSummary | null, data = stockWithSignal([]), now = EVENING) =>
    analyzeStock('swing', data, brokers, shortSettings, NO_CONDITIONS, now)

  it('compares the price with the leading brokers and plans the lots', () => {
    const insight = analyze(summary())!
    expect(insight.costGap).toBeCloseTo(1040 / 800 - 1)
    expect(insight.checks).toContainEqual({ name: 'cost', tone: 'bad' })
    expect(insight.checks).toContainEqual({ name: 'brokers', tone: 'good' })
    expect(insight.stance).toBe('wait')
    expect(insight.lots!.loss).toBeLessThanOrEqual(shortSettings.risk.capitalMillion * 10_000)
  })

  it('ignores broker data that is missing, old, or from before a split', () => {
    const split = { type: 'split', date: SIGNAL_DATE, numerator: 2, denominator: 1 } as const
    expect(analyze(null)?.brokers).toBeNull()
    expect(analyze(summary({ to: TRADING_DATES[SIGNAL_INDEX - 2] }))?.brokers).toBeNull()
    expect(
      analyze(summary(), stockWithSignal([], { corporateActions: [split] }))?.brokers,
    ).toBeNull()
  })

  it('gives no verdict on an old price', () => {
    expect(analyze(summary(), undefined, EVENING + 7 * 86_400_000)).toBeNull()
  })
})

describe('broker data', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const call = (query: string) => handler(new Request(`http://localhost/api/broker${query}`))
  // Rows as documented on indexalpha.id.
  const documented = {
    success: true,
    data: [
      {
        code: 'SQ',
        buy_freq: 4044,
        buy_volume: 26837300,
        buy_value: 185357180000,
        sell_freq: 586,
        sell_volume: 1499300,
        sell_value: 10374017500,
        buy_avg: 6906.7,
        sell_avg: 6919.24,
      },
    ],
    error: null,
  }

  beforeEach(async () => {
    setActivePinia(createPinia())
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('INDEXALPHA_API_KEY', 'test-key')
    await Promise.all([database.brokers.clear(), database.watchlist.clear()])
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    fetchMock.mockReset()
  })

  it('asks for one range and keeps the key out of the answer and the address', async () => {
    fetchMock.mockResolvedValue(Response.json(documented))
    const response = await call('?kode=bbca&periode=bulan')
    const text = await response.text()
    expect(brokerSummarySchema.parse(JSON.parse(text))).toMatchObject({
      code: 'BBCA',
      brokers: [{ code: 'SQ', buyValue: 185357180000, sellVolume: 1499300 }],
    })
    expect(text).not.toContain('test-key')
    const [url, init] = fetchMock.mock.calls[0]!
    expect(String(url)).toMatch(
      /^https:\/\/api\.indexalpha\.id\/stocks\/broker-summary\?ticker=BBCA&from=/,
    )
    expect(String(url)).not.toContain('test-key')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-key')
    expect(response.headers.get('Netlify-Vary')).toBe('query=kode|periode')
    expect(response.headers.get('Netlify-CDN-Cache-Control')).toContain('max-age=3600')
  })

  it.each(['?kode=BBCA', '?kode=BBCA&periode=tahun', '?kode=BB&periode=bulan'])(
    'rejects %j without using the quota',
    async (query) => {
      expect((await call(query)).status).toBe(400)
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it('explains a missing key without calling the source', async () => {
    vi.stubEnv('INDEXALPHA_API_KEY', '')
    const response = await call('?kode=BBCA&periode=bulan')
    expect(response.status).toBe(503)
    expect((await response.json()).error.code).toBe('NOT_CONFIGURED')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    [401, 'KEY_REJECTED'],
    [403, 'QUOTA_USED'],
    [429, 'RATE_LIMITED'],
    [500, 'UPSTREAM_ERROR'],
  ])('asks once and does not cache status %i', async (status, code) => {
    fetchMock.mockResolvedValue(new Response('{}', { status }))
    const response = await call('?kode=BBCA&periode=bulan')
    expect((await response.json()).error.code).toBe(code)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Netlify-CDN-Cache-Control')).toBeNull()
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('remembers a loaded summary and keeps it when the next load fails', async () => {
    fetchMock.mockResolvedValue(Response.json(summary({ code: 'BBCA' })))
    await useBrokerStore().load('BBCA', 'bulan')

    setActivePinia(createPinia())
    const store = useBrokerStore()
    await store.loadSaved()
    expect(store.get('BBCA', 'bulan')?.brokers).toHaveLength(10)
    expect(store.get('BBCA', 'minggu')).toBeNull()

    fetchMock.mockRejectedValue(new Error('offline'))
    await store.load('BBCA', 'bulan')
    expect(store.failure?.message).toContain('Periksa koneksi')
    expect(store.get('BBCA', 'bulan')).not.toBeNull()
  })

  it('keeps a note when its favorite is removed and added again', async () => {
    const store = useWatchlistStore()
    await store.load()
    await store.toggle('BBCA')
    await store.saveNote('BBCA', 'Beli di bawah 8.000')
    await store.toggle('BBCA')
    await store.toggle('BBCA')
    setActivePinia(createPinia())
    const reopened = useWatchlistStore()
    await reopened.load()
    expect(reopened.notes.get('BBCA')).toBe('Beli di bawah 8.000')
  })
})
