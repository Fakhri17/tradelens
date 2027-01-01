<script setup lang="ts">
import { computed } from 'vue'

import type { EvaluatedSignal } from '@/core/strategies/swing'
import type { Settings } from '@/schemas/settings'
import { formatCondition, formatNumber, formatRatio, formatRupiahWords } from '@/utils/format'

const { signal, settings } = defineProps<{ signal: EvaluatedSignal; settings: Settings }>()

const rows = computed(() => {
  const { general, swing } = settings
  const { candle, indicators, previousRsi, marketCondition, criteria } = signal
  const fast = `EMA ${swing.emaFast}`
  const slow = `EMA ${swing.emaSlow}`
  return [
    {
      label: `Harga tutup di atas ${slow}`,
      value: `${formatNumber(candle.close)}, ${slow} ${formatNumber(indicators.emaSlow ?? 0)}`,
      passed: criteria.closeAboveEmaSlow,
    },
    {
      label: `${fast} di atas ${slow}`,
      value: `${fast} ${formatNumber(indicators.emaFast ?? 0)}`,
      passed: criteria.emaFastAboveEmaSlow,
    },
    {
      label: `RSI ${swing.rsiPeriod} baru naik melewati ${formatNumber(swing.rsiLevel)}`,
      value: `dari ${formatNumber(previousRsi)} ke ${formatNumber(indicators.rsi ?? 0)}`,
      passed: criteria.rsiCrossover,
    },
    {
      label: `Volume lebih dari ${formatNumber(swing.volumeMultiplier)} kali rata-rata ${swing.volumePeriod} hari`,
      value: `${formatRatio(indicators.relativeVolume ?? 0)} kali`,
      passed: criteria.volumeAboveAverage,
    },
    {
      label: `Nilai transaksi harian minimal Rp ${formatNumber(general.minAverageValueBillion)} miliar`,
      value: `rata-rata ${formatRupiahWords(indicators.averageValue ?? 0)}`,
      passed: criteria.liquidity,
    },
    {
      label: 'IHSG tidak sedang Bearish',
      value: formatCondition(marketCondition),
      passed: criteria.market,
    },
  ].filter(({ passed }) => passed !== undefined)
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
