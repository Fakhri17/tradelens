import { stanceLabels } from '@/config/flow'
import { strategyLabels } from '@/config/strategies'
import type { Check, StockInsight, Tone } from '@/core/flow/verdict'
import { formatCondition, formatSignedPercent } from './format'

const pick = (tone: Tone, good: string, caution: string, bad: string) =>
  ({ good, caution, bad })[tone]

const strategyOf = ({ row }: StockInsight) =>
  row.signal ? strategyLabels[row.signal.strategy].name : ''

export function describeCheck({ name, tone }: Check, insight: StockInsight): string {
  const { row, brokers, costGap, marketCondition } = insight
  const strategy = strategyOf(insight)
  switch (name) {
    case 'signal':
      if (tone === 'good') return `Semua syarat ${strategy} terpenuhi`
      return row.status === 'watch'
        ? `Syarat ${strategy} tinggal sedikit lagi`
        : `Syarat ${strategy} belum lengkap`
    case 'trend':
      return pick(tone, 'Tren harga naik', 'Harga masih mendatar', 'Tren harga turun')
    case 'flow':
      return pick(
        tone,
        'Volume 20 hari condong ke sisi beli',
        'Volume 20 hari masih seimbang',
        'Volume 20 hari condong ke sisi jual',
      )
    case 'brokers':
      return pick(
        tone,
        'Pembelian terkumpul di sedikit broker',
        'Broker belum condong beli atau jual',
        'Penjualan terkumpul di sedikit broker',
      )
    case 'cost': {
      const average = brokers ? 'rata-rata beli 3 broker teratas' : 'harga rata-rata 20 hari'
      const gap = `Harga ${formatSignedPercent(costGap!)} dari ${average}`
      return tone === 'good' ? gap : `${gap}, rawan ambil untung`
    }
    case 'market':
      return `IHSG ${formatCondition(marketCondition)}`
    case 'liquidity':
      return tone === 'good' ? 'Ramai, gampang dijual lagi' : 'Transaksinya sepi, susah dijual lagi'
  }
}

const shortNames: Partial<Record<Check['name'], string>> = {
  trend: 'Tren turun',
  flow: 'Tekanan jual',
  brokers: 'Broker distribusi',
  cost: 'Rawan ambil untung',
  liquidity: 'Transaksi sepi',
}

export const listWarnings = ({ checks }: StockInsight) =>
  checks.flatMap(({ name, tone }) => (tone === 'bad' ? (shortNames[name] ?? []) : []))

export function explainStance(insight: StockInsight): string {
  const { stance, checks, row } = insight
  const badCount = checks.filter(({ tone }) => tone === 'bad').length
  if (stance === 'ready') return `Sinyal ${strategyOf(insight)} muncul dan tidak ada tanda buruk.`
  if (stance === 'avoid') return `Ada ${badCount} tanda buruk di saham ini.`
  if (!row.signal) return 'Riwayat harganya belum cukup untuk menghitung sinyal.'
  return row.status === 'met'
    ? `Sinyal ${strategyOf(insight)} muncul, tapi masih ada 1 tanda buruk.`
    : `Sinyal ${strategyOf(insight)} belum muncul.`
}

export const stanceOf = ({ stance }: StockInsight) => stanceLabels[stance]
