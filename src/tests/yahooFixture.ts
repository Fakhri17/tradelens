type Row = [
  time: string,
  open: number | null,
  high: number | null,
  low: number | null,
  close: number | null,
  volume: number | null,
  adjClose?: number | null,
]

const seconds = (time: string) => Date.parse(time) / 1000

export const validRow: Row = ['2026-12-30T09:00:00+07:00', 100, 110, 95, 105, 1000, 101]

export function chartPayload(
  rows: Row[],
  overrides: { symbol?: string; events?: unknown; lastTrade?: string } = {},
) {
  return {
    chart: {
      result: [
        {
          meta: {
            symbol: overrides.symbol ?? 'TEST.JK',
            currency: 'IDR',
            longName: 'PT Contoh Tbk',
            regularMarketTime: seconds(overrides.lastTrade ?? '2026-12-30T16:14:00+07:00'),
            currentTradingPeriod: {
              regular: {
                start: seconds('2026-12-30T09:00:00+07:00'),
                end: seconds('2026-12-30T16:15:00+07:00'),
              },
            },
          },
          timestamp: rows.map(([time]) => seconds(time)),
          events: overrides.events,
          indicators: {
            quote: [
              {
                open: rows.map((row) => row[1]),
                high: rows.map((row) => row[2]),
                low: rows.map((row) => row[3]),
                close: rows.map((row) => row[4]),
                volume: rows.map((row) => row[5]),
              },
            ],
            adjclose: [{ adjclose: rows.map((row) => row[6] ?? null) }],
          },
        },
      ],
      error: null,
    },
  }
}

export const sparkStock = (
  symbol: string,
  prices: [time: string, close: number | null][],
  meta: { lastTrade?: string; currency?: string } = {},
) => ({
  symbol,
  response: [
    {
      meta: {
        symbol,
        currency: meta.currency ?? 'IDR',
        longName: 'PT Contoh Tbk',
        regularMarketTime: seconds(meta.lastTrade ?? '2026-12-30T16:14:00+07:00'),
        regularMarketPrice: 105,
        regularMarketVolume: 1000,
        currentTradingPeriod: {
          regular: {
            start: seconds('2026-12-30T09:00:00+07:00'),
            end: seconds('2026-12-30T16:15:00+07:00'),
          },
        },
      },
      timestamp: prices.map(([time]) => seconds(time)),
      indicators: { quote: [{ close: prices.map(([, close]) => close) }] },
    },
  ],
})

export const sparkPayload = (...result: unknown[]) => ({ spark: { result, error: null } })
