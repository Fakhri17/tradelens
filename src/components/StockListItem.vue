<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import { phaseLabels } from '@/config/flow'
import { strategyLabels } from '@/config/strategies'
import { listLimits, type StockRow, type Trend } from '@/core/screener/stockList'
import {
  formatCompany,
  formatDate,
  formatNumber,
  formatRupiah,
  formatRupiahWords,
  formatSignedPercent,
} from '@/utils/format'
import SparkLine from './SparkLine.vue'
import WatchlistButton from './WatchlistButton.vue'

const { row, failure, isLoading } = defineProps<{
  row: StockRow
  failure: string | undefined
  isLoading: boolean
}>()

const trendLabels: Record<Trend, string> = {
  up: 'Tren naik',
  down: 'Tren turun',
  flat: 'Harga mendatar',
}

const oneDecimal = (value: number) => formatNumber(Math.round(value * 10) / 10)

const reading = computed(() => {
  const { summary } = row
  if (!summary) return isLoading ? 'Mengambil harga' : (failure ?? 'Harganya belum ada.')
  if (summary.isStale) return `Harga lama, terakhir ${formatDate(summary.date)}`

  const { trend, relativeVolume, rsi, phase } = summary
  const parts = [trend && trendLabels[trend]]
  if (relativeVolume !== null) {
    if (relativeVolume >= listLimits.busyVolume) {
      parts.push(`ramai ${oneDecimal(relativeVolume)} kali dari biasanya`)
    } else if (relativeVolume <= listLimits.quietVolume) parts.push('lagi sepi')
  }
  if (rsi !== null && rsi <= listLimits.oversoldRsi) parts.push('sudah turun banyak')
  if (rsi !== null && rsi >= listLimits.overboughtRsi) parts.push('sudah naik banyak')
  if (phase === 'quietBuying' || phase === 'quietSelling') {
    parts.push(phaseLabels[phase].name.toLowerCase())
  }
  return parts.filter(Boolean).join(', ')
})

const colorOf = (change: number | null) => {
  if (!change) return 'text-muted'
  return change > 0 ? 'text-up' : 'text-down'
}
</script>

<template>
  <li
    class="relative grid grid-cols-[minmax(0,1fr)_4rem_auto_2.75rem] items-center gap-x-2 border-b border-line px-4 py-3 last:border-b-0 focus-within:bg-soft/50 hover:bg-soft/50 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_6rem_8rem_2.75rem] md:gap-x-5"
  >
    <div class="min-w-0">
      <RouterLink
        :to="{ name: 'stock', params: { kode: row.code }, query: { strategi: row.signals[0] } }"
        class="text-lg font-bold after:absolute after:inset-0 active:text-accent"
      >
        {{ row.code }}
      </RouterLink>
      <p class="truncate text-sm text-muted">
        {{ row.summary ? formatCompany(row.summary.name) : row.sector }}
      </p>
    </div>

    <div class="col-span-full row-start-2 mt-1 md:col-span-1 md:col-start-2 md:row-start-1 md:mt-0">
      <p>{{ reading }}</p>
      <p v-if="row.summary" class="text-sm text-muted">
        <template v-if="row.summary.monthChange !== null">
          Sebulan {{ formatSignedPercent(row.summary.monthChange) }},
        </template>
        1 lot {{ formatRupiahWords(row.summary.lotPrice) }}
      </p>
      <p v-if="row.signals.length" class="text-sm font-bold text-accent">
        Cocok buat {{ row.signals.map((name) => strategyLabels[name].name).join(' dan ') }}
      </p>
    </div>

    <div :class="colorOf(row.summary?.monthChange ?? null)">
      <SparkLine v-if="row.summary" :values="row.summary.monthCloses" class="w-full" />
    </div>

    <div class="text-right whitespace-nowrap">
      <template v-if="row.summary">
        <p class="text-lg font-bold">{{ formatRupiah(row.summary.price) }}</p>
        <p
          v-if="row.summary.change !== null"
          class="text-sm font-semibold"
          :class="colorOf(row.summary.change)"
        >
          {{ formatSignedPercent(row.summary.change) }}
        </p>
      </template>
    </div>

    <WatchlistButton class="relative" :code="row.code" compact />
  </li>
</template>
