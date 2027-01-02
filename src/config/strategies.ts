import type { CriterionName } from '../core/strategies/strategy'
import type { StrategyName } from '../schemas/strategy'

export const strategyLabels: Record<StrategyName, { name: string; hint: string }> = {
  swing: { name: 'Swing', hint: 'tahan beberapa hari' },
  bpjs: { name: 'BPJS', hint: 'beli pagi, jual sore' },
  bsjp: { name: 'BSJP', hint: 'beli sore, jual besok pagi' },
}

export const criterionLabels: Record<CriterionName, string> = {
  closeAboveEmaFast: 'harga di atas rata-rata',
  closeAboveEmaSlow: 'harga di atas rata-rata',
  emaFastAboveEmaSlow: 'tren naik',
  rsiCrossover: 'tenaga beli baru menguat',
  closeNearHigh: 'harga dekat titik tertinggi',
  volumeAboveAverage: 'volume ramai',
  belowUpperLimit: 'belum mentok ARA',
  liquidity: 'gampang dijual lagi',
  market: 'IHSG tidak lagi turun',
}
