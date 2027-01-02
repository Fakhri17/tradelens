import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getCapital, getResult, summarizeJournal, toCsv } from '@/core/journal/journal'
import { database } from '@/lib/indexeddb/database'
import { createBackup, restoreBackup } from '@/repositories/backupRepository'
import { saveSettings } from '@/repositories/settingsRepository'
import { addToWatchlist } from '@/repositories/watchlistRepository'
import { backupSchema } from '@/schemas/backup'
import { journalEntrySchema, type JournalEntry } from '@/schemas/journal'
import { settingsSchema } from '@/schemas/settings'
import { useJournalStore } from '@/stores/journal'

const open: JournalEntry = {
  code: 'BBRI',
  strategy: 'swing',
  lots: 10,
  entryAt: '2026-12-30T09:05',
  entryPrice: 1000,
  buyFee: 1500,
  stop: 950,
  target: null,
  exit: null,
  reason: '',
  notes: '',
}
const sold = (price: number, overrides: Partial<JournalEntry> = {}): JournalEntry => ({
  ...open,
  exit: { at: '2027-01-04T09:01', price, fee: 2750 },
  ...overrides,
})

beforeEach(async () => {
  setActivePinia(createPinia())
  await Promise.all(database.tables.map((table) => table.clear()))
})

afterEach(() => vi.restoreAllMocks())

describe('results', () => {
  it('uses the prices and fees of the user, and counts trading days', () => {
    expect(getCapital(open)).toBe(1_001_500)
    expect(getResult(open)).toBeNull()
    // 31 December and 1 January are holidays, followed by a weekend.
    expect(getResult(sold(1100))).toEqual({
      exitDate: '2027-01-04',
      grossProfit: 100_000,
      netProfit: 95_750,
      netReturn: 95_750 / 1_001_500,
      days: 2,
    })
  })

  it('summarizes closed trades in total, per strategy and per month', () => {
    const earlier = { at: '2026-12-30T15:45', price: 990, fee: 0 }
    const summary = summarizeJournal([
      open,
      sold(1100),
      sold(1000, { strategy: 'bpjs', buyFee: 0, exit: earlier }),
    ])
    expect(summary).toMatchObject({
      openCount: 1,
      total: { trades: 2, wins: 1, winRate: 0.5, netProfit: 85_750, profitFactor: 9.575 },
      months: [
        { date: '2026-12-01', count: 1, netProfit: -10_000 },
        { date: '2027-01-01', count: 1, netProfit: 95_750 },
      ],
    })
    expect(
      summary.strategies.map(({ strategy, summary: { trades } }) => [strategy, trades]),
    ).toEqual([
      ['swing', 1],
      ['bpjs', 1],
      ['bsjp', 0],
    ])
  })
})

describe('validation', () => {
  const issues = (overrides: object) =>
    journalEntrySchema
      .safeParse({ ...sold(1100), ...overrides })
      .error?.issues.map(({ path }) => path.join('.'))

  it.each([
    ['a sale before the purchase', { entryAt: '2027-01-04T09:02' }, ['exit.at']],
    [
      'a sale without a price',
      { exit: { at: '2027-01-04T09:01', price: '', fee: 0 } },
      ['exit.price'],
    ],
    ['half a lot', { lots: 0.5 }, ['lots']],
    ['an empty fee', { buyFee: '' }, ['buyFee']],
    ['a time without a clock', { entryAt: '2026-12-30' }, ['entryAt']],
    ['a wrong code', { code: 'BBR' }, ['code']],
  ])('rejects %s', (_, overrides, paths) => {
    expect(issues(overrides)).toEqual(paths)
  })

  it('accepts a sale in the same minute and a lower case code', () => {
    const entry = { ...sold(1100), code: 'bbri', entryAt: '2027-01-04T09:01' }
    expect(journalEntrySchema.parse(entry).code).toBe('BBRI')
  })
})

it('writes CSV that survives quotes, line breaks and formulas', () => {
  const [header, ...lines] = toCsv([
    sold(1100, { reason: '=HYPERLINK("x")', notes: 'baris 1\nbaris 2, "kutip"' }),
    open,
  ]).split('\r\n')
  expect(header?.split(',')).toHaveLength(19)
  expect(lines[0]).toBe(
    '"BBRI","Swing","Sudah dijual","2026-12-30 09:05",1000,10,1500,950,,"2027-01-04 09:01",1100,2750,' +
      '1001500,100000,95750,9.56,2,"\'=HYPERLINK(""x"")","baris 1\nbaris 2, ""kutip"""',
  )
  expect(lines[1]).toBe(
    '"BBRI","Swing","Masih dipegang","2026-12-30 09:05",1000,10,1500,950,,,,,1001500,,,,,"",""',
  )
})

describe('store', () => {
  it('adds, changes and removes entries, newest purchase first', async () => {
    const store = useJournalStore()
    await store.save(open)
    await store.save({ ...open, code: 'TLKM', entryAt: '2027-01-04T09:00' })
    expect(store.entries?.map(({ code }) => code)).toEqual(['TLKM', 'BBRI'])

    const { id } = store.entries![1]!
    await store.save({ ...sold(1100), id })
    expect(store.entries).toHaveLength(2)
    expect(store.entries![1]).toMatchObject({ id, exit: { price: 1100 } })

    await store.remove(id!)
    expect(store.entries?.map(({ code }) => code)).toEqual(['TLKM'])
  })

  it('reports blocked storage instead of showing an empty journal', async () => {
    vi.spyOn(database.journal, 'toArray').mockRejectedValue(new Error('blocked'))
    vi.spyOn(database.journal, 'put').mockRejectedValue(new Error('full'))
    const store = useJournalStore()
    await store.load()
    expect(store.entries).toBeNull()
    expect(store.error).toContain('tidak bisa dibuka')
    await expect(store.save(open)).rejects.toThrow('full')
  })
})

describe('backup', () => {
  const custom = settingsSchema.parse({ risk: { riskPercent: 2 } })

  async function fill() {
    await saveSettings(custom)
    await addToWatchlist('BBCA', 'Tunggu turun')
    await useJournalStore().save(sold(1100))
  }

  it('restores everything from its own file, replacing later changes', async () => {
    await fill()
    const { backup, damagedCount } = await createBackup()
    const file = JSON.stringify(backup)
    expect(damagedCount).toBe(0)

    await saveSettings(settingsSchema.parse({}))
    await addToWatchlist('TLKM')
    await useJournalStore().save(open)
    await restoreBackup(backupSchema.parse(JSON.parse(file)))

    expect((await createBackup()).backup).toEqual({ ...backup, exportedAt: expect.any(String) })
    expect(backup).toMatchObject({ settings: custom, watchlist: ['BBCA'], journal: [sold(1100)] })
    expect(backup.notes).toEqual({ BBCA: 'Tunggu turun' })
  })

  it('accepts a backup from before notes existed', async () => {
    await fill()
    const { notes, ...older } = (await createBackup()).backup
    expect(notes).not.toEqual({})
    expect(backupSchema.parse(older).notes).toEqual({})
  })

  it('leaves the current data alone when restoring fails halfway', async () => {
    await fill()
    const { backup } = await createBackup()
    const twice = { ...backup, watchlist: [], journal: [...backup.journal, ...backup.journal] }
    await expect(restoreBackup(twice)).rejects.toThrow()
    expect((await createBackup()).backup).toMatchObject({
      watchlist: ['BBCA'],
      journal: backup.journal,
    })
  })

  it('counts damaged rows and refuses to make an empty backup of blocked storage', async () => {
    await fill()
    await database.table('journal').add({ code: 'rusak' })
    const { backup, damagedCount } = await createBackup()
    expect(backup.journal).toHaveLength(1)
    expect(damagedCount).toBe(1)

    vi.spyOn(database.journal, 'toArray').mockRejectedValue(new Error('blocked'))
    await expect(createBackup()).rejects.toThrow('blocked')
  })

  it.each([
    ['another app', { app: 'lain' }],
    ['a newer version', { version: 2 }],
    ['a damaged entry', { journal: [{ ...open, lots: 'x' }] }],
  ])('rejects a file from %s', async (_, overrides) => {
    const { backup } = await createBackup()
    expect(backupSchema.safeParse({ ...backup, ...overrides }).success).toBe(false)
  })
})
