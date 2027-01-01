<script setup lang="ts">
import { computed, watch } from 'vue'
import { storeToRefs } from 'pinia'

import PriceChart from '@/components/PriceChart.vue'
import StrategySignal from '@/components/StrategySignal.vue'
import WatchlistButton from '@/components/WatchlistButton.vue'
import { useNow } from '@/composables/useNow'
import { useStrategyQuery } from '@/composables/useStrategyQuery'
import { holidayCalendars, tradingHours } from '@/config/exchange'
import { getDataStatus } from '@/core/market/dataStatus'
import {
  computeStrategyIndicators,
  getIndicatorPeriods,
  getSignal,
} from '@/core/strategies/strategies'
import { useMarketStore } from '@/stores/market'
import { useSettingsStore } from '@/stores/settings'
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  formatSignedNumber,
  formatSignedPercent,
} from '@/utils/format'

const { code } = defineProps<{ code: string }>()

const market = useMarketStore()
const { data, error, isLoading, index, indexError, conditions } = storeToRefs(market)
const { settings } = storeToRefs(useSettingsStore())

const lastCandle = computed(() => data.value?.candles.at(-1))
const change = computed(() => {
  const previous = data.value?.candles.at(-2)
  if (!lastCandle.value || !previous) return null
  const amount = lastCandle.value.close - previous.close
  return { amount, ratio: amount / previous.close }
})
const changeColor = computed(() => {
  if (!change.value?.amount) return 'text-muted'
  return change.value.amount > 0 ? 'text-up' : 'text-down'
})
const recentCandles = computed(() => data.value?.candles.slice(-20).reverse() ?? [])

const now = useNow()

const status = computed(() => {
  if (!data.value || !lastCandle.value) return null
  const date = formatDate(lastCandle.value.date)
  return {
    closing: { label: 'Data penutupan', detail: date },
    provisional: { label: 'Data sementara', detail: `${date}, harga masih bisa berubah` },
    delayed: {
      label: 'Data tertunda',
      detail: `harga terakhir dari ${formatDateTime(data.value.marketTime)}`,
    },
    stale: {
      label: 'Data basi',
      detail: `terakhir ${date}, belum memuat penutupan hari bursa terbaru`,
    },
  }[getDataStatus(data.value, now.value, settings.value.general.maxDelayMinutes)]
})

const strategy = useStrategyQuery()
const periods = computed(() => getIndicatorPeriods(strategy.value, settings.value))
const indicators = computed(() =>
  data.value ? computeStrategyIndicators(strategy.value, data.value.candles, settings.value) : [],
)
const needsIndex = computed(() => settings.value.general.rejectBearishMarket)
const signal = computed(() => {
  const isIndexPending = needsIndex.value && !index.value && !indexError.value
  if (!data.value || isIndexPending) return null
  return getSignal(
    strategy.value,
    data.value,
    indicators.value,
    settings.value,
    conditions.value,
    now.value,
  )
})
const isCalendarVerified = [tradingHours, ...holidayCalendars].every(({ verified }) => verified)

watch(
  () => code,
  (value) => market.load(value),
  { immediate: true },
)
watch(needsIndex, (isNeeded) => isNeeded && market.loadIndex(), { immediate: true })
</script>

<template>
  <div v-if="data && lastCandle">
    <div class="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h1 class="text-2xl font-bold">{{ data.code }}</h1>
        <p class="text-muted">{{ data.name }}</p>
        <p class="mt-4 text-5xl font-bold tracking-tight">{{ formatRupiah(lastCandle.close) }}</p>
        <p v-if="change" class="mt-2">
          <span class="font-semibold" :class="changeColor">
            {{ formatSignedNumber(change.amount) }} ({{ formatSignedPercent(change.ratio) }})
          </span>
          dari penutupan sebelumnya
        </p>
        <p v-if="status" class="mt-1 text-muted">
          <strong class="text-ink">{{ status.label }}</strong> {{ status.detail }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <WatchlistButton :code="data.code" />
        <button
          type="button"
          :disabled="isLoading"
          class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-white active:bg-accent-strong disabled:border-line disabled:bg-transparent disabled:text-muted"
          @click="market.load(code, { refresh: true })"
        >
          {{ isLoading ? 'Memuat ulang' : 'Muat ulang data' }}
        </button>
      </div>
    </div>

    <p v-if="error" role="alert" class="mt-4 font-semibold text-down">
      {{ error }} Angka di halaman ini masih dari pengambilan sebelumnya.
    </p>

    <StrategySignal
      v-if="signal"
      v-model:strategy="strategy"
      class="mt-10"
      :code="data.code"
      :signal="signal"
      :settings="settings"
      :candle-count="data.candles.length"
      :now="now"
    />

    <section class="mt-10" aria-labelledby="chart-title">
      <h2 id="chart-title" class="mb-3 text-lg font-bold">Harga harian</h2>
      <PriceChart
        :candles="data.candles"
        :indicators="indicators"
        :ema-fast-period="periods.emaFast"
        :ema-slow-period="periods.emaSlow"
      />
    </section>

    <details class="mt-6 border-y border-line">
      <summary class="py-3 font-semibold text-accent hover:underline active:text-accent-strong">
        Lihat {{ recentCandles.length }} hari bursa terakhir dalam tabel
      </summary>
      <div class="overflow-x-auto pb-4" tabindex="0" role="region" aria-label="Tabel harga harian">
        <table class="w-full min-w-2xl text-right">
          <thead class="text-sm text-muted">
            <tr class="border-b border-line">
              <th scope="col" class="py-2 text-left font-normal">Tanggal</th>
              <th scope="col" class="py-2 font-normal">Buka</th>
              <th scope="col" class="py-2 font-normal">Tertinggi</th>
              <th scope="col" class="py-2 font-normal">Terendah</th>
              <th scope="col" class="py-2 font-normal">Tutup</th>
              <th scope="col" class="py-2 font-normal">Tutup disesuaikan</th>
              <th scope="col" class="py-2 font-normal">Volume</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="candle in recentCandles" :key="candle.date" class="border-b border-line">
              <th scope="row" class="py-2 text-left font-normal">{{ formatDate(candle.date) }}</th>
              <td>{{ formatNumber(candle.open) }}</td>
              <td>{{ formatNumber(candle.high) }}</td>
              <td>{{ formatNumber(candle.low) }}</td>
              <td class="font-semibold">{{ formatNumber(candle.close) }}</td>
              <td>{{ candle.adjClose === null ? 'Tidak ada' : formatNumber(candle.adjClose) }}</td>
              <td>{{ formatNumber(candle.volume) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>

    <div class="mt-10 grid gap-10 md:grid-cols-[3fr_2fr]">
      <section aria-labelledby="source-title">
        <h2 id="source-title" class="text-lg font-bold">Asal data</h2>
        <dl class="mt-2">
          <div class="flex justify-between gap-4 border-b border-line py-2">
            <dt class="text-muted">Sumber</dt>
            <dd class="text-right">{{ data.source }}, tidak resmi dan bisa tertunda</dd>
          </div>
          <div class="flex justify-between gap-4 border-b border-line py-2">
            <dt class="text-muted">Waktu data</dt>
            <dd class="text-right">{{ formatDateTime(data.marketTime) }}</dd>
          </div>
          <div class="flex justify-between gap-4 border-b border-line py-2">
            <dt class="text-muted">Terakhir diambil</dt>
            <dd class="text-right">{{ formatDateTime(data.fetchedAt) }}</dd>
          </div>
          <div class="flex justify-between gap-4 border-b border-line py-2">
            <dt class="text-muted">Hari bursa terbaca</dt>
            <dd class="text-right">
              {{ data.candles.length }} hari, {{ data.skippedCandles }} dilewati karena tidak valid
            </dd>
          </div>
          <div
            v-if="!isCalendarVerified"
            class="flex justify-between gap-4 border-b border-line py-2"
          >
            <dt class="text-muted">Jam dan libur bursa</dt>
            <dd class="text-right">BELUM DIVERIFIKASI ke idx.co.id</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="action-title">
        <h2 id="action-title" class="text-lg font-bold">Dividen dan split, 2 tahun terakhir</h2>
        <ul v-if="data.corporateActions.length" class="mt-2">
          <li
            v-for="action in data.corporateActions"
            :key="`${action.type}-${action.date}`"
            class="flex justify-between gap-4 border-b border-line py-2"
          >
            <span class="text-muted">{{ formatDate(action.date) }}</span>
            <span v-if="action.type === 'dividend'">
              Dividen {{ formatRupiah(action.amount) }} per lembar
            </span>
            <span v-else>Split {{ action.numerator }}:{{ action.denominator }}</span>
          </li>
        </ul>
        <p v-else class="mt-2">{{ data.source }} tidak mencatat dividen atau split.</p>
        <p class="mt-3 text-sm text-muted">
          Harga sebelum split sudah disesuaikan oleh {{ data.source }}, jadi bisa berbeda dari harga
          transaksi saat itu.
        </p>
      </section>
    </div>
  </div>

  <div v-else-if="error" role="alert">
    <h1 class="text-2xl font-bold">Data {{ code }} belum bisa ditampilkan</h1>
    <p class="mt-2 max-w-prose">{{ error }}</p>
    <button
      type="button"
      class="mt-5 h-11 rounded bg-accent px-4 font-semibold text-white hover:bg-accent-strong active:underline"
      @click="market.load(code)"
    >
      Coba lagi
    </button>
  </div>

  <div v-else role="status" class="min-h-[40rem]">
    <h1 class="text-2xl font-bold">{{ code }}</h1>
    <p class="mt-2 text-muted">Mengambil harga harian 2 tahun terakhir.</p>
  </div>
</template>
