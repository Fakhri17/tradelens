<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { getSector } from '@/config/stocks'
import { criterionLabels, strategyLabels } from '@/config/strategies'
import type { ScreenerRow, ScorePart } from '@/core/screener/screener'
import { getMinimumCandles } from '@/core/strategies/strategies'
import type { CriterionName } from '@/core/strategies/strategy'
import type { Settings } from '@/schemas/settings'
import type { StrategyName } from '@/schemas/strategy'
import {
  formatCompact,
  formatCompany,
  formatDateTime,
  formatNumber,
  formatRupiah,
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
  trend: 'Tren harga',
  momentum: 'Tenaga beli',
  volume: 'Keramaian',
  liquidity: 'Gampang dijual lagi',
  market: 'Arah IHSG',
  signal: 'Syarat yang terpenuhi',
}

const isOpen = ref(false)

const change = computed(() => row.signal?.indicators.priceChange ?? 0)
const changeColor = computed(() => {
  if (change.value === 0) return 'text-muted'
  return change.value > 0 ? 'text-up' : 'text-down'
})
const reading = computed(() => {
  if (row.signal) {
    const criteria = Object.entries(row.signal.criteria) as [CriterionName, boolean][]
    const missing = criteria.filter(([, isPassed]) => !isPassed)
    if (!missing.length) return `Semua ${criteria.length} syarat terpenuhi.`
    const names = [...new Set(missing.map(([name]) => criterionLabels[name]))].join(', ')
    return `${criteria.length - missing.length} dari ${criteria.length} syarat terpenuhi. Belum: ${names}.`
  }
  if (row.status === 'insufficient') {
    return `Baru ada ${row.data?.candles.length} hari bursa, butuh ${getMinimumCandles(strategy, settings)}.`
  }
  if (failure) return failure
  return strategy === 'bsjp'
    ? `Harganya terlambat lebih dari ${settings.general.maxDelayMinutes} menit.`
    : 'Harga penutupan terbaru belum masuk.'
})
</script>

<template>
  <li class="border-b border-line px-4 py-4 last:border-b-0 sm:px-6">
    <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
      <div>
        <RouterLink
          :to="{ name: 'stock', params: { kode: row.code }, query: { strategi: strategy } }"
          class="inline-flex min-h-11 min-w-11 items-center text-lg link md:min-h-0"
        >
          {{ row.code }}
        </RouterLink>
        <p class="text-sm text-muted">
          <template v-if="row.data">{{ formatCompany(row.data.name) }}, </template>
          {{ getSector(row.code) ?? 'bidang usaha belum tercatat' }}
        </p>
      </div>
      <p v-if="row.signal" class="text-right">
        <span class="text-lg font-bold">{{ formatRupiah(row.signal.candle.close) }}</span>
        <span class="block text-sm font-semibold" :class="changeColor">
          {{ formatSignedPercent(change) }}
        </span>
      </p>
    </div>
    <p class="mt-2">{{ reading }}</p>

    <TradingPlan
      v-if="row.signal && row.status === 'met'"
      class="mt-3"
      :signal="row.signal"
      :settings="settings"
      :now="now"
    />

    <div class="mt-1 flex flex-wrap items-center gap-x-4">
      <button
        v-if="row.signal"
        type="button"
        :aria-expanded="isOpen"
        class="min-h-11 link"
        @click="isOpen = !isOpen"
      >
        {{ isOpen ? 'Tutup rincian' : 'Lihat rincian' }}
        <span class="sr-only">, {{ row.code }}</span>
      </button>
      <WatchlistButton :code="row.code" />
    </div>

    <div
      v-if="isOpen && row.signal && row.data"
      class="mt-2 grid gap-x-10 gap-y-6 md:grid-cols-[3fr_2fr]"
    >
      <div>
        <h4 class="font-bold">Syarat {{ strategyLabels[strategy].name }}</h4>
        <StrategyCriteria :signal="row.signal" :settings="settings" />
      </div>
      <div>
        <h4 class="font-bold">Skor {{ row.score }} dari 100</h4>
        <dl>
          <div
            v-for="part in row.scoreParts"
            :key="part.key"
            class="flex justify-between gap-4 border-b border-line py-2.5"
          >
            <dt>{{ scoreLabels[part.key] }}</dt>
            <dd>{{ formatNumber(part.points) }} dari {{ formatNumber(part.maximum) }}</dd>
          </div>
        </dl>
        <p class="mt-3 text-sm text-muted">
          Volume {{ formatCompact(row.signal.candle.volume) }} lembar. Biasanya bergerak
          {{ formatRupiah(row.signal.indicators.atr ?? 0) }} per hari. Data {{ row.data.source }}
          {{ formatDateTime(row.data.marketTime) }}.
        </p>
      </div>
    </div>
  </li>
</template>
