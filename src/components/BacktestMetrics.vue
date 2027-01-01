<script setup lang="ts">
import { computed } from 'vue'

import type { PeriodResult } from '@/core/backtest/runBacktest'
import {
  formatNumber,
  formatPercent,
  formatRupiahWords,
  formatSignedPercent,
  formatSignedRupiah,
} from '@/utils/format'

const { inSample, outOfSample } = defineProps<{
  inSample: PeriodResult
  outOfSample: PeriodResult | null
}>()

type Format = (value: number) => string

const show = (value: number | null, format: Format) =>
  value === null ? 'Tidak ada' : format(value)
const formatDrawdown: Format = (ratio) => formatSignedPercent(-ratio)

const groups: {
  title: string
  rows: { label: string; hint?: string; value: (result: PeriodResult) => string }[]
}[] = [
  {
    title: 'Hasil',
    rows: [
      {
        label: 'Laba kotor',
        hint: 'Sebelum fee dan slippage, sudah termasuk dividen sebelum pajak.',
        value: ({ metrics }) => formatSignedRupiah(metrics.grossProfit),
      },
      {
        label: 'Total biaya',
        hint: 'Fee beli, fee jual, dan slippage.',
        value: ({ metrics }) => formatSignedRupiah(-metrics.costs),
      },
      {
        label: 'Laba bersih',
        value: ({ metrics }) => formatSignedRupiah(metrics.netProfit),
      },
      {
        label: 'Modal yang dibutuhkan',
        hint: 'Modal awal terkecil yang cukup untuk membeli di semua trade.',
        value: ({ metrics }) => formatRupiahWords(metrics.capital),
      },
      {
        label: 'Return bersih',
        hint: 'Laba bersih dibanding modal yang dibutuhkan.',
        value: ({ metrics }) => show(metrics.netReturn, formatSignedPercent),
      },
      {
        label: 'Beli dan tahan, periode sama',
        hint: 'Membeli saham yang sama di awal periode, lalu baru menjualnya di akhir.',
        value: ({ buyAndHold }) => show(buyAndHold.metrics.netReturn, formatSignedPercent),
      },
    ],
  },
  {
    title: 'Trade',
    rows: [
      { label: 'Trade selesai', value: ({ metrics }) => formatNumber(metrics.trades) },
      {
        label: 'Untung, rugi, impas',
        value: ({ metrics }) => `${metrics.wins}, ${metrics.losses}, ${metrics.breakeven}`,
      },
      { label: 'Win rate', value: ({ metrics }) => show(metrics.winRate, formatPercent) },
      {
        label: 'Expectancy',
        hint: 'Rata-rata untung atau rugi bersih per trade.',
        value: ({ metrics }) => show(metrics.expectancy, formatSignedRupiah),
      },
      {
        label: 'Profit factor',
        hint: 'Total untung dibagi total rugi. Di bawah 1 berarti rugi.',
        value: ({ metrics }) => show(metrics.profitFactor, formatNumber),
      },
      {
        label: 'Rata-rata untung',
        value: ({ metrics }) => show(metrics.averageWin, formatSignedRupiah),
      },
      {
        label: 'Rata-rata rugi',
        value: ({ metrics }) => show(metrics.averageLoss, formatSignedRupiah),
      },
      {
        label: 'Risk/reward aktual',
        hint: 'Rata-rata untung dibagi rata-rata rugi.',
        value: ({ metrics }) => show(metrics.payoffRatio, formatNumber),
      },
    ],
  },
  {
    title: 'Risiko',
    rows: [
      {
        label: 'Drawdown terbesar',
        hint: 'Penurunan terdalam dari titik tertinggi modal.',
        value: ({ metrics }) => show(metrics.maxDrawdownRatio, formatDrawdown),
      },
      {
        label: 'Drawdown beli dan tahan',
        value: ({ buyAndHold }) => show(buyAndHold.metrics.maxDrawdownRatio, formatDrawdown),
      },
      {
        label: 'Untung beruntun terpanjang',
        value: ({ metrics }) => `${metrics.longestWinStreak} trade`,
      },
      {
        label: 'Rugi beruntun terpanjang',
        value: ({ metrics }) => `${metrics.longestLossStreak} trade`,
      },
      {
        label: 'Rata-rata lama ditahan',
        hint: 'Dalam hari bursa, termasuk hari beli dan hari jual.',
        value: ({ metrics }) => show(metrics.averageDays, formatNumber),
      },
      {
        label: 'Waktu memegang saham',
        hint: 'Bagian hari bursa saat ada posisi, dirata-rata untuk semua saham.',
        value: ({ metrics }) => show(metrics.exposure, formatPercent),
      },
    ],
  },
]

// On a phone two amounts leave no room for the label, so the label gets its own line.
const rowLayout = computed(() => (outOfSample ? 'max-sm:grid max-sm:grid-cols-2' : ''))
const columns = computed(() => [
  { label: 'Data awal', result: inSample },
  ...(outOfSample ? [{ label: 'Data akhir', result: outOfSample }] : []),
])
</script>

<template>
  <table class="w-full">
    <thead class="text-sm text-muted">
      <tr :class="rowLayout">
        <th scope="col" class="py-2 text-left font-normal max-sm:col-span-full">
          Ukuran, setelah biaya
        </th>
        <th
          v-for="{ label } in columns"
          :key="label"
          scope="col"
          class="py-2 pl-4 text-right font-normal"
        >
          {{ label }}
        </th>
      </tr>
    </thead>
    <tbody v-for="group in groups" :key="group.title">
      <tr class="border-y border-line">
        <th scope="rowgroup" :colspan="columns.length + 1" class="pt-5 pb-2 text-left">
          {{ group.title }}
        </th>
      </tr>
      <tr
        v-for="row in group.rows"
        :key="row.label"
        class="border-b border-line align-baseline"
        :class="rowLayout"
      >
        <th scope="row" class="py-2 text-left font-normal max-sm:col-span-full">
          {{ row.label }}
          <span v-if="row.hint" class="block text-sm text-muted">{{ row.hint }}</span>
        </th>
        <td
          v-for="{ label, result } in columns"
          :key="label"
          class="py-2 pl-4 text-right font-semibold whitespace-nowrap"
        >
          {{ row.value(result) }}
        </td>
      </tr>
    </tbody>
  </table>
</template>
