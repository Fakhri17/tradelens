<script setup lang="ts">
import { computed } from 'vue'

import type { EvaluatedSignal } from '@/core/strategies/strategies'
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
  const { general, swing, bpjs } = settings
  const { strategy, candle, indicators, previousRsi, marketCondition, criteria } = signal
  const { volumePeriod, volumeMultiplier } = settings[strategy]
  const fast = `EMA ${strategy === 'swing' ? swing.emaFast : bpjs.emaPeriod}`
  const slow = `EMA ${swing.emaSlow}`
  const close = formatNumber(candle.close)
  const emaFast = `${fast} ${formatNumber(indicators.emaFast ?? 0)}`
  const { rangePosition } = indicators

  const texts: Record<CriterionName, { label: string; value: string }> = {
    closeAboveEmaFast: { label: `Harga tutup di atas ${fast}`, value: `${close}, ${emaFast}` },
    closeAboveEmaSlow: {
      label: `Harga tutup di atas ${slow}`,
      value: `${close}, ${slow} ${formatNumber(indicators.emaSlow ?? 0)}`,
    },
    emaFastAboveEmaSlow: { label: `${fast} di atas ${slow}`, value: emaFast },
    rsiCrossover: {
      label: `RSI ${swing.rsiPeriod} baru naik melewati ${formatNumber(swing.rsiLevel)}`,
      value: `dari ${formatNumber(previousRsi ?? 0)} ke ${formatNumber(indicators.rsi ?? 0)}`,
    },
    closeNearHigh: {
      label: `Posisi penutupan minimal ${formatNumber(bpjs.minRangePositionPercent)}%`,
      value:
        rangePosition === null
          ? 'tidak bisa dihitung, harga tidak bergerak hari itu'
          : `${formatPercent(rangePosition)}, 100% berarti tutup di harga tertinggi`,
    },
    volumeAboveAverage: {
      label: `Volume lebih dari ${formatNumber(volumeMultiplier)} kali rata-rata ${volumePeriod} hari`,
      value: `${formatRatio(indicators.relativeVolume ?? 0)} kali`,
    },
    liquidity: {
      label: `Nilai transaksi harian minimal Rp ${formatNumber(general.minAverageValueBillion)} miliar`,
      value: `rata-rata ${formatRupiahWords(indicators.averageValue ?? 0)}`,
    },
    market: { label: 'IHSG tidak sedang Bearish', value: formatCondition(marketCondition) },
  }
  return (Object.keys(criteria) as CriterionName[]).map((name) => ({
    ...texts[name],
    passed: criteria[name],
  }))
})
</script>

<template>
  <ul class="border-t border-line">
    <li
      v-for="row in rows"
      :key="row.label"
      class="flex items-baseline justify-between gap-4 border-b border-line py-2"
    >
      <span>
        {{ row.label }}
        <span class="block text-sm text-muted">{{ row.value }}</span>
      </span>
      <span class="font-semibold" :class="row.passed ? 'text-up' : 'text-down'">
        {{ row.passed ? 'Lolos' : 'Gagal' }}
      </span>
    </li>
  </ul>
</template>
