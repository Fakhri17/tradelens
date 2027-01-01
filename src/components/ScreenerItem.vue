<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { getSector } from '@/config/stocks'
import { strategyLabels } from '@/config/strategies'
import type { ScreenerRow, ScorePart } from '@/core/screener/screener'
import { getMinimumCandles } from '@/core/strategies/strategies'
import type { Settings } from '@/schemas/settings'
import type { StrategyName } from '@/schemas/strategy'
import {
  formatCompact,
  formatDateTime,
  formatNumber,
  formatRupiah,
  formatRupiahWords,
  formatSignedPercent,
} from '@/utils/format'
import StrategyCriteria from './StrategyCriteria.vue'
import TradingPlan from './TradingPlan.vue'
import WatchlistButton from './WatchlistButton.vue'

const { strategy, row, settings, failure, now } = defineProps<{
  strategy: StrategyName
  row: ScreenerRow
  settings: Settings
  failure: string | undefined
  now: number
}>()

const scoreLabels: Record<ScorePart['key'], string> = {
  trend: 'Tren',
  momentum: 'Momentum',
  volume: 'Volume',
  liquidity: 'Likuiditas',
  market: 'Kondisi pasar',
  signal: 'Kualitas sinyal',
}

const isOpen = ref(false)

const change = computed(() => row.signal?.indicators.priceChange ?? 0)
const changeColor = computed(() => {
  if (change.value === 0) return 'text-muted'
  return change.value > 0 ? 'text-up' : 'text-down'
})
const missingReason = computed(() => {
  if (row.status === 'insufficient') {
    return `Baru ada ${row.data?.candles.length} hari bursa, butuh ${getMinimumCandles(strategy, settings)}.`
  }
  if (failure) return failure
  return strategy === 'bsjp'
    ? `Data terlambat lebih dari ${settings.general.maxDelayMinutes} menit.`
    : 'Data basi, penutupan terbaru belum masuk.'
})
</script>

<template>
  <li class="border-b border-line py-3">
    <div
      class="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-2 md:grid-cols-[1fr_8rem_12rem_4rem]"
    >
      <div>
        <RouterLink
          :to="{ name: 'stock', params: { kode: row.code }, query: { strategi: strategy } }"
          class="inline-flex min-h-11 items-center text-lg font-bold text-accent underline hover:text-accent-strong active:no-underline md:min-h-0"
        >
          {{ row.code }}
        </RouterLink>
        <p class="text-sm text-muted">
          <template v-if="row.data">{{ row.data.name }}, </template>
          {{ getSector(row.code) ?? 'sektor belum tercatat' }}
        </p>
      </div>

      <template v-if="row.signal">
        <p class="text-right">
          <span class="text-lg font-bold">{{ formatRupiah(row.signal.candle.close) }}</span>
          <span class="block text-sm font-semibold" :class="changeColor">
            {{ formatSignedPercent(change) }}
          </span>
        </p>
        <p class="text-sm md:text-right">
          Volume {{ formatNumber(row.signal.indicators.relativeVolume ?? 0) }} kali rata-rata
          <span class="block text-muted">
            {{ formatRupiahWords(row.signal.indicators.averageValue ?? 0) }} per hari
          </span>
        </p>
        <p class="text-right">
          <span class="text-sm text-muted">Skor</span>
          <span class="block text-lg font-bold">{{ row.score }}</span>
        </p>
      </template>
      <p v-else class="col-span-2 md:col-span-3">{{ missingReason }}</p>
    </div>

    <TradingPlan
      v-if="row.signal && row.status === 'met'"
      class="mt-3"
      :signal="row.signal"
      :settings="settings"
      :now="now"
    />

    <div class="flex flex-wrap items-center gap-x-6">
      <button
        v-if="row.signal"
        type="button"
        :aria-expanded="isOpen"
        class="h-11 font-semibold text-accent underline hover:text-accent-strong active:no-underline"
        @click="isOpen = !isOpen"
      >
        {{ isOpen ? 'Tutup rincian' : 'Lihat rincian' }}
        <span class="sr-only">, {{ row.code }}</span>
      </button>
      <WatchlistButton :code="row.code" />
    </div>

    <div
      v-if="isOpen && row.signal && row.data"
      class="mt-2 mb-4 grid gap-x-10 gap-y-6 md:grid-cols-2"
    >
      <div>
        <h4 class="mb-2 font-bold">Syarat {{ strategyLabels[strategy].name }}</h4>
        <StrategyCriteria :signal="row.signal" :settings="settings" />
      </div>
      <div>
        <h4 class="mb-2 font-bold">Isi skor {{ row.score }} dari 100</h4>
        <dl class="border-t border-line">
          <div
            v-for="part in row.scoreParts"
            :key="part.key"
            class="flex justify-between gap-4 border-b border-line py-2"
          >
            <dt>{{ scoreLabels[part.key] }}</dt>
            <dd>{{ formatNumber(part.points) }} dari {{ formatNumber(part.maximum) }}</dd>
          </div>
        </dl>
        <p class="mt-3 text-sm text-muted">
          Volume {{ formatCompact(row.signal.candle.volume) }} lembar, ATR
          {{ settings.swing.atrPeriod }} {{ formatRupiah(row.signal.indicators.atr ?? 0) }}. Data
          {{ row.data.source }} {{ formatDateTime(row.data.marketTime) }}.
        </p>
      </div>
    </div>
  </li>
</template>
