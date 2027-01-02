<script setup lang="ts">
import { computed, ref } from 'vue'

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
    title: 'Yang paling penting',
    rows: [
      {
        label: 'Hasil dibanding modal',
        hint: 'Setelah semua biaya.',
        value: ({ metrics }) => show(metrics.netReturn, formatSignedPercent),
      },
      {
        label: 'Kalau cuma beli lalu diamkan',
        hint: 'Saham yang sama dibeli di awal periode, lalu baru dijual di akhir.',
        value: ({ buyAndHold }) => show(buyAndHold.metrics.netReturn, formatSignedPercent),
      },
      {
        label: 'Turun terdalam',
        hint: 'Penurunan modal terbesar dari titik tertingginya (drawdown).',
        value: ({ metrics }) => show(metrics.maxDrawdownRatio, formatDrawdown),
      },
      {
        label: 'Persentase menang',
        hint: 'Berapa dari 100 transaksi yang untung (win rate).',
        value: ({ metrics }) => show(metrics.winRate, formatPercent),
      },
      {
        label: 'Rata-rata hasil per transaksi',
        hint: 'Untung dan ruginya dirata-rata (expectancy).',
        value: ({ metrics }) => show(metrics.expectancy, formatSignedRupiah),
      },
    ],
  },
  {
    title: 'Uang',
    rows: [
      {
        label: 'Hasil sebelum biaya',
        hint: 'Sudah termasuk dividen sebelum pajak.',
        value: ({ metrics }) => formatSignedRupiah(metrics.grossProfit),
      },
      {
        label: 'Total biaya',
        hint: 'Biaya beli, biaya jual, dan selisih harga saat order terisi (slippage).',
        value: ({ metrics }) => formatSignedRupiah(-metrics.costs),
      },
      {
        label: 'Hasil bersih',
        value: ({ metrics }) => formatSignedRupiah(metrics.netProfit),
      },
      {
        label: 'Modal yang dibutuhkan',
        hint: 'Modal awal terkecil yang cukup untuk semua pembelian.',
        value: ({ metrics }) => formatRupiahWords(metrics.capital),
      },
    ],
  },
  {
    title: 'Transaksi',
    rows: [
      { label: 'Transaksi selesai', value: ({ metrics }) => formatNumber(metrics.trades) },
      {
        label: 'Untung, rugi, impas',
        value: ({ metrics }) => `${metrics.wins}, ${metrics.losses}, ${metrics.breakeven}`,
      },
      {
        label: 'Untung dibanding rugi',
        hint: 'Total untung dibagi total rugi (profit factor). Di bawah 1 berarti rugi.',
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
        label: 'Besar untung dibanding besar rugi',
        hint: 'Rata-rata untung dibagi rata-rata rugi (risk/reward).',
        value: ({ metrics }) => show(metrics.payoffRatio, formatNumber),
      },
    ],
  },
  {
    title: 'Risiko dan waktu',
    rows: [
      {
        label: 'Turun terdalam kalau beli lalu diamkan',
        value: ({ buyAndHold }) => show(buyAndHold.metrics.maxDrawdownRatio, formatDrawdown),
      },
      {
        label: 'Untung beruntun terpanjang',
        value: ({ metrics }) => `${metrics.longestWinStreak} kali`,
      },
      {
        label: 'Rugi beruntun terpanjang',
        value: ({ metrics }) => `${metrics.longestLossStreak} kali`,
      },
      {
        label: 'Rata-rata lama ditahan',
        hint: 'Dalam hari bursa, termasuk hari beli dan hari jual.',
        value: ({ metrics }) => show(metrics.averageDays, formatNumber),
      },
      {
        label: 'Waktu memegang saham',
        hint: 'Bagian dari hari bursa saat ada saham yang dipegang, dirata-rata untuk semua saham.',
        value: ({ metrics }) => show(metrics.exposure, formatPercent),
      },
    ],
  },
]

const isComplete = ref(false)
const shownGroups = computed(() => (isComplete.value ? groups : groups.slice(0, 1)))

// On a phone two amounts leave no room for the label, so the label gets its own line.
const rowLayout = computed(() => (outOfSample ? 'max-sm:grid max-sm:grid-cols-2' : ''))
const columns = computed(() => [
  { label: 'Uji coba', result: inSample },
  ...(outOfSample ? [{ label: 'Uji akhir', result: outOfSample }] : []),
])
</script>

<template>
  <div>
    <table id="backtest-metrics" class="w-full">
      <thead class="text-sm text-muted">
        <tr :class="rowLayout">
          <th scope="col" class="py-2 text-left font-normal max-sm:col-span-full">Angka</th>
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
      <tbody v-for="group in shownGroups" :key="group.title">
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
          <th scope="row" class="py-2.5 text-left font-normal max-sm:col-span-full">
            {{ row.label }}
            <span v-if="row.hint" class="block text-sm text-muted">{{ row.hint }}</span>
          </th>
          <td
            v-for="{ label, result } in columns"
            :key="label"
            class="py-2.5 pl-4 text-right font-semibold whitespace-nowrap"
          >
            {{ row.value(result) }}
          </td>
        </tr>
      </tbody>
    </table>
    <button
      type="button"
      aria-controls="backtest-metrics"
      :aria-expanded="isComplete"
      class="min-h-11 link"
      @click="isComplete = !isComplete"
    >
      {{ isComplete ? 'Tampilkan yang penting saja' : 'Lihat semua angka' }}
    </button>
  </div>
</template>
