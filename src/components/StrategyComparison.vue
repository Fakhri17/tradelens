<script setup lang="ts">
import { computed } from 'vue'

import { strategyLabels } from '@/config/strategies'
import type { StrategyComparison } from '@/core/backtest/runBacktest'
import type { Metrics } from '@/schemas/backtest'
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  formatSignedRupiah,
} from '@/utils/format'

const { comparison } = defineProps<{ comparison: StrategyComparison }>()

const columns = computed(() => [
  ...comparison.strategies.map(({ strategy, metrics }) => ({
    name: strategyLabels[strategy].name,
    metrics,
  })),
  { name: 'Beli dan tahan', metrics: comparison.buyAndHold },
])

const show = (value: number | null, format: (value: number) => string) =>
  value === null ? 'Tidak ada' : format(value)

const rows: { label: string; value: (metrics: Metrics) => string }[] = [
  { label: 'Laba bersih', value: ({ netProfit }) => formatSignedRupiah(netProfit) },
  { label: 'Return bersih', value: ({ netReturn }) => show(netReturn, formatSignedPercent) },
  {
    label: 'Expectancy per trade',
    value: ({ expectancy }) => show(expectancy, formatSignedRupiah),
  },
  { label: 'Profit factor', value: ({ profitFactor }) => show(profitFactor, formatNumber) },
  {
    label: 'Drawdown terbesar',
    value: ({ maxDrawdownRatio }) => show(maxDrawdownRatio, (ratio) => formatSignedPercent(-ratio)),
  },
  { label: 'Win rate', value: ({ winRate }) => show(winRate, formatPercent) },
  { label: 'Trade selesai', value: ({ trades }) => formatNumber(trades) },
]
</script>

<template>
  <section aria-labelledby="comparison-title">
    <h2 id="comparison-title" class="text-lg font-bold">Perbandingan strategi</h2>
    <p class="mt-1 max-w-prose text-sm text-muted">
      Memakai data awal saja, di tanggal yang sama untuk semua:
      {{ formatDate(comparison.period.from) }} sampai {{ formatDate(comparison.period.to) }}.
      Angkanya bisa berbeda dari hasil di atas kalau hasil di atas mulai lebih awal. Angka BSJP
      hanya perkiraan kasar (proxy).
    </p>
    <div
      class="mt-2 overflow-x-auto"
      tabindex="0"
      role="region"
      aria-label="Tabel perbandingan strategi"
    >
      <table class="w-full text-right text-sm sm:text-base">
        <thead class="text-sm text-muted">
          <tr class="border-b border-line align-bottom">
            <th scope="col" class="py-2 text-left font-normal">Ukuran, setelah biaya</th>
            <th
              v-for="{ name } in columns"
              :key="name"
              scope="col"
              class="py-2 pl-2 font-normal sm:pl-4"
            >
              {{ name }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.label" class="border-b border-line">
            <th scope="row" class="py-2 text-left font-normal">{{ row.label }}</th>
            <td
              v-for="{ name, metrics } in columns"
              :key="name"
              class="py-2 pl-2 font-semibold whitespace-nowrap sm:pl-4"
            >
              {{ row.value(metrics) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
