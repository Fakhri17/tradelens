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
  { name: 'Beli lalu diamkan', metrics: comparison.buyAndHold },
])

const show = (value: number | null, format: (value: number) => string) =>
  value === null ? 'Tidak ada' : format(value)

const rows: { label: string; value: (metrics: Metrics) => string }[] = [
  { label: 'Hasil bersih', value: ({ netProfit }) => formatSignedRupiah(netProfit) },
  { label: 'Dibanding modal', value: ({ netReturn }) => show(netReturn, formatSignedPercent) },
  {
    label: 'Rata-rata per transaksi',
    value: ({ expectancy }) => show(expectancy, formatSignedRupiah),
  },
  { label: 'Untung dibanding rugi', value: ({ profitFactor }) => show(profitFactor, formatNumber) },
  {
    label: 'Turun terdalam',
    value: ({ maxDrawdownRatio }) => show(maxDrawdownRatio, (ratio) => formatSignedPercent(-ratio)),
  },
  { label: 'Persentase menang', value: ({ winRate }) => show(winRate, formatPercent) },
  { label: 'Transaksi selesai', value: ({ trades }) => formatNumber(trades) },
]
</script>

<template>
  <section aria-labelledby="comparison-title">
    <h2 id="comparison-title" class="text-xl font-bold">Dibanding strategi lain</h2>
    <p class="mt-1 max-w-prose text-sm text-muted">
      Semuanya diuji di tanggal yang sama, {{ formatDate(comparison.period.from) }} sampai
      {{ formatDate(comparison.period.to) }}, memakai data uji coba saja. Kalau hasil di atas
      dimulai lebih awal, angkanya bisa beda. Angka BSJP cuma perkiraan kasar.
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
            <th scope="col" class="py-2 text-left font-normal">Setelah biaya</th>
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
