// Every entry comes from press reports that quote BEI, because idx.co.id blocks automated access.
// Check each one on idx.co.id, then set its `verified` to true.
interface RuleSource {
  source: string
  effectiveFrom: string | null
  effectiveTo: string | null
  verified: boolean
}

interface TradingSession {
  start: string
  end: string
}

interface TradingSchedule {
  preOpening: TradingSession
  session1: TradingSession
  session2: TradingSession
  preClosing: TradingSession
  postTrading: TradingSession
}

type PriceLimit = { percent: number } | { rupiah: number }

interface AutoRejectionBand {
  upToPrice: number
  upper: PriceLimit
  lower: PriceLimit
}

export const SHARES_PER_LOT = 100

// The daily candle can still change shortly after trading ends because the data source is delayed.
export const CLOSE_GRACE_MINUTES = 30

const regularSchedule: TradingSchedule = {
  preOpening: { start: '08:45', end: '09:00' },
  session1: { start: '09:00', end: '12:00' },
  session2: { start: '13:30', end: '15:50' },
  preClosing: { start: '15:50', end: '16:02' },
  postTrading: { start: '16:02', end: '16:15' },
}

export const tradingHours: RuleSource & { regular: TradingSchedule; friday: TradingSchedule } = {
  source:
    'https://www.kafsekuritas.co.id/id/post/bursa-saham-buka-jam-berapa-jadwal-lengkap-perdagangan-bei-terbaru-november-2026',
  effectiveFrom: null,
  effectiveTo: null,
  verified: false,
  regular: regularSchedule,
  friday: {
    ...regularSchedule,
    session1: { start: '09:00', end: '11:30' },
    session2: { start: '14:00', end: '15:50' },
  },
}

export const holidayCalendars: (RuleSource & { dates: string[] })[] = [
  {
    source:
      'Peng-00213/BEI.POP/10-2024 dan Peng-00149/BEI.POP/08-2025, tanggal dari hari tanpa transaksi di data Yahoo Finance',
    effectiveFrom: '2025-01-01',
    effectiveTo: '2025-12-31',
    verified: false,
    dates: [
      '2025-01-01',
      '2025-01-27',
      '2025-01-28',
      '2025-01-29',
      '2025-03-28',
      '2025-03-31',
      '2025-04-01',
      '2025-04-02',
      '2025-04-03',
      '2025-04-04',
      '2025-04-07',
      '2025-04-18',
      '2025-05-01',
      '2025-05-12',
      '2025-05-13',
      '2025-05-29',
      '2025-05-30',
      '2025-06-06',
      '2025-06-09',
      '2025-06-27',
      '2025-08-18',
      '2025-09-05',
      '2025-12-25',
      '2025-12-26',
      '2025-12-31',
    ],
  },
  {
    source: 'Peng-00171/BEI.POP/09-2025, cocok dengan hari tanpa transaksi di data Yahoo Finance',
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-12-31',
    verified: false,
    dates: [
      '2026-01-01',
      '2026-01-16',
      '2026-02-16',
      '2026-02-17',
      '2026-03-18',
      '2026-03-19',
      '2026-03-20',
      '2026-03-23',
      '2026-03-24',
      '2026-04-03',
      '2026-05-01',
      '2026-05-14',
      '2026-05-15',
      '2026-05-27',
      '2026-05-28',
      '2026-06-01',
      '2026-06-16',
      '2026-08-17',
      '2026-08-25',
      '2026-12-24',
      '2026-12-25',
      '2026-12-31',
    ],
  },
  {
    source: 'Peng-00169/BEI.POP/09-2026',
    effectiveFrom: '2027-01-01',
    effectiveTo: '2027-12-31',
    verified: false,
    dates: [
      '2027-01-01',
      '2027-01-05',
      '2027-02-05',
      '2027-03-08',
      '2027-03-09',
      '2027-03-10',
      '2027-03-11',
      '2027-03-12',
      '2027-03-15',
      '2027-03-25',
      '2027-03-26',
      '2027-05-06',
      '2027-05-17',
      '2027-05-18',
      '2027-05-19',
      '2027-05-20',
      '2027-06-01',
      '2027-08-17',
      '2027-12-24',
      '2027-12-31',
    ],
  },
]

export const isCalendarVerified = [tradingHours, ...holidayCalendars].every(
  ({ verified }) => verified,
)

export const tickSizes: RuleSource & { bands: { belowPrice: number; tick: number }[] } = {
  source: 'Peraturan II-A butir VI.5, tidak berubah di Kep-00136/BEI/09-2026',
  effectiveFrom: null,
  effectiveTo: null,
  verified: false,
  bands: [
    { belowPrice: 200, tick: 1 },
    { belowPrice: 500, tick: 2 },
    { belowPrice: 2_000, tick: 5 },
    { belowPrice: 5_000, tick: 10 },
    { belowPrice: Infinity, tick: 25 },
  ],
}

// Main, Development and New Economy boards only. The reference price is the previous close.
export const autoRejectionRules: (RuleSource & {
  minimumPrice: number
  bands: AutoRejectionBand[]
})[] = [
  {
    source: 'Kep-00055/BEI/03-2023, Kep-00196/BEI/12-2024',
    effectiveFrom: '2023-09-04',
    effectiveTo: '2025-04-07',
    verified: false,
    minimumPrice: 50,
    bands: [
      { upToPrice: 200, upper: { percent: 35 }, lower: { percent: 35 } },
      { upToPrice: 5_000, upper: { percent: 25 }, lower: { percent: 25 } },
      { upToPrice: Infinity, upper: { percent: 20 }, lower: { percent: 20 } },
    ],
  },
  {
    source: 'Kep-00003/BEI/04-2025',
    effectiveFrom: '2025-04-08',
    effectiveTo: '2026-09-27',
    verified: false,
    minimumPrice: 50,
    bands: [
      { upToPrice: 200, upper: { percent: 35 }, lower: { percent: 15 } },
      { upToPrice: 5_000, upper: { percent: 25 }, lower: { percent: 15 } },
      { upToPrice: Infinity, upper: { percent: 20 }, lower: { percent: 15 } },
    ],
  },
  {
    source: 'Kep-00136/BEI/09-2026',
    effectiveFrom: '2026-09-28',
    effectiveTo: '2026-10-18',
    verified: false,
    minimumPrice: 1,
    bands: [
      { upToPrice: 10, upper: { rupiah: 1 }, lower: { rupiah: 1 } },
      { upToPrice: 200, upper: { percent: 35 }, lower: { percent: 15 } },
      { upToPrice: 5_000, upper: { percent: 25 }, lower: { percent: 15 } },
      { upToPrice: Infinity, upper: { percent: 20 }, lower: { percent: 15 } },
    ],
  },
  {
    source: 'Kep-00157/BEI/10-2026',
    effectiveFrom: '2026-10-19',
    effectiveTo: '2026-10-19',
    verified: false,
    minimumPrice: 1,
    bands: [
      { upToPrice: 10, upper: { rupiah: 1 }, lower: { rupiah: 1 } },
      { upToPrice: 200, upper: { percent: 35 }, lower: { percent: 7 } },
      { upToPrice: 5_000, upper: { percent: 25 }, lower: { percent: 7 } },
      { upToPrice: Infinity, upper: { percent: 20 }, lower: { percent: 7 } },
    ],
  },
  {
    source: 'Kep-00158/BEI/10-2026, diperpanjang oleh Kep-00186/BEI/12-2026',
    effectiveFrom: '2026-10-20',
    effectiveTo: '2027-06-30',
    verified: false,
    minimumPrice: 1,
    bands: [
      { upToPrice: 10, upper: { rupiah: 1 }, lower: { rupiah: 1 } },
      { upToPrice: 14, upper: { percent: 35 }, lower: { rupiah: 1 } },
      { upToPrice: 200, upper: { percent: 35 }, lower: { percent: 7 } },
      { upToPrice: 5_000, upper: { percent: 25 }, lower: { percent: 7 } },
      { upToPrice: Infinity, upper: { percent: 20 }, lower: { percent: 7 } },
    ],
  },
]
