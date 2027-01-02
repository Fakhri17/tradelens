<script setup lang="ts">
import { computed } from 'vue'

import { getIndicatorPeriods, type EvaluatedSignal } from '@/core/strategies/strategies'
import type { CriterionName } from '@/core/strategies/strategy'
import type { Settings } from '@/schemas/settings'
import {
  formatCondition,
  formatNumber,
  formatPercent,
  formatRatio,
  formatRupiahWords,
} from '@/utils/format'

const { signal, settings } = defineProps<{ signal: EvaluatedSignal; settings: Settings }>()

const rows = computed(() => {
  const { general, swing } = settings
  const { strategy, candle, indicators, previousRsi, marketCondition, criteria } = signal
  const { volumePeriod, volumeMultiplier } = settings[strategy]
  const { minRangePositionPercent } = settings[strategy === 'bsjp' ? 'bsjp' : 'bpjs']
  const fast = `rata-rata ${getIndicatorPeriods(strategy, settings).emaFast} hari`
  const slow = `rata-rata ${swing.emaSlow} hari`
  const close = `harga ${formatNumber(candle.close)}`
  const emaFast = `${fast} ${formatNumber(indicators.emaFast ?? 0)}`
  const emaSlow = `${slow} ${formatNumber(indicators.emaSlow ?? 0)}`
  const minPosition = `${formatNumber(minRangePositionPercent)}%`
  const { rangePosition } = indicators

  const texts: Record<CriterionName, { label: string; value: string }> = {
    closeAboveEmaFast: { label: `Harga di atas ${fast}`, value: `${close}, ${emaFast}` },
    closeAboveEmaSlow: { label: `Harga di atas ${slow}`, value: `${close}, ${emaSlow}` },
    emaFastAboveEmaSlow: {
      label: `Tren naik: ${fast} di atas ${slow}`,
      value: `${emaFast}, ${emaSlow}`,
    },
    rsiCrossover: {
      label: 'Tenaga beli baru menguat',
      value: `RSI ${swing.rsiPeriod} harus naik melewati ${formatNumber(swing.rsiLevel)}, sekarang dari ${formatNumber(previousRsi ?? 0)} ke ${formatNumber(indicators.rsi ?? 0)}`,
    },
    closeNearHigh: {
      label: 'Harga dekat titik tertinggi hari itu',
      value:
        rangePosition === null
          ? 'tidak bisa dihitung, harganya tidak bergerak hari itu'
          : `posisinya ${formatPercent(rangePosition)}, minimal ${minPosition} (100% berarti pas di titik tertinggi)`,
    },
    belowUpperLimit: {
      label: 'Belum mentok batas naik harian (ARA)',
      value: `harga tertinggi hari itu ${formatNumber(candle.high)}`,
    },
    volumeAboveAverage: {
      label: 'Lebih ramai dari biasanya',
      value: `volume ${formatRatio(indicators.relativeVolume ?? 0)} kali rata-rata ${volumePeriod} hari, harus lebih dari ${formatNumber(volumeMultiplier)} kali`,
    },
    liquidity: {
      label: 'Gampang dijual lagi',
      value: `transaksi rata-rata ${formatRupiahWords(indicators.averageValue ?? 0)} per hari, minimal Rp ${formatNumber(general.minAverageValueBillion)} miliar`,
    },
    market: { label: 'IHSG tidak lagi turun', value: formatCondition(marketCondition) },
  }
  return (Object.keys(criteria) as CriterionName[]).map((name) => ({
    ...texts[name],
    passed: criteria[name],
  }))
})
</script>

<template>
  <ul class="max-w-3xl">
    <li
      v-for="row in rows"
      :key="row.label"
      class="flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-b-0"
    >
      <span>
        {{ row.label }}
        <span class="block text-sm text-muted">{{ row.value }}</span>
      </span>
      <span class="shrink-0 text-sm" :class="row.passed ? 'font-semibold text-up' : 'text-muted'">
        {{ row.passed ? 'Terpenuhi' : 'Belum' }}
      </span>
    </li>
  </ul>
</template>
