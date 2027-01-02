<script setup lang="ts">
import { computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import BandarPanel from '@/components/BandarPanel.vue'
import NoteField from '@/components/NoteField.vue'
import PriceChart, { type PriceLevel } from '@/components/PriceChart.vue'
import PriceStatus from '@/components/PriceStatus.vue'
import StrategySignal from '@/components/StrategySignal.vue'
import WatchlistButton from '@/components/WatchlistButton.vue'
import { useInsight } from '@/composables/useInsight'
import { useNow } from '@/composables/useNow'
import { useStrategyQuery } from '@/composables/useStrategyQuery'
import { theme } from '@/composables/useTheme'
import { isCalendarVerified } from '@/config/exchange'
import { getSector } from '@/config/stocks'
import { strategyLabels } from '@/config/strategies'
import { getPhases, getPhaseStarts } from '@/core/flow/moneyFlow'
import { getClosedCandles } from '@/core/market/dataStatus'
import { summarizeStock } from '@/core/screener/stockList'
import {
  computeStrategyIndicators,
  getIndicatorPeriods,
  getSignal,
  getSignalDates,
} from '@/core/strategies/strategies'
import { useMarketStore } from '@/stores/market'
import { useSettingsStore } from '@/stores/settings'
import { useWatchlistStore } from '@/stores/watchlist'
import {
  formatCompany,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  formatRupiahWords,
  formatSignedPercent,
} from '@/utils/format'

const { code } = defineProps<{ code: string }>()

const market = useMarketStore()
const { data, error, isLoading, index, indexError, conditions } = storeToRefs(market)
const { settings } = storeToRefs(useSettingsStore())
const { codes: favorites } = storeToRefs(useWatchlistStore())
const analyze = useInsight()

const lastCandle = computed(() => data.value?.candles.at(-1))
const recentCandles = computed(() => data.value?.candles.slice(-20).reverse() ?? [])

const now = useNow()

const strategy = useStrategyQuery()
const periods = computed(() => getIndicatorPeriods(strategy.value, settings.value))
const indicators = computed(() =>
  data.value ? computeStrategyIndicators(strategy.value, data.value.candles, settings.value) : [],
)
const needsIndex = computed(() => settings.value.general.rejectBearishMarket)
const insight = computed(() => data.value && analyze(data.value, strategy.value, now.value))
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

// Null while the IHSG filter has no data to judge with, which is not the same as no signals.
const pastSignalDates = computed(() => {
  if (!data.value || (needsIndex.value && !conditions.value.size)) return null
  return getSignalDates(
    strategy.value,
    getClosedCandles(data.value),
    indicators.value,
    settings.value,
    conditions.value,
  )
})
const signalDates = computed(() => {
  const dates = pastSignalDates.value
  const current = signal.value
  if (!dates || current?.status !== 'met' || dates.includes(current.candle.date)) return dates
  return [...dates, current.candle.date]
})

const levels = computed((): PriceLevel[] => {
  if (!insight.value) return []
  const { stance, plan, brokers, flow } = insight.value
  const average = brokers?.leaderAverage ?? flow?.averagePrice
  const { stop, target } = (stance !== 'avoid' && plan) || { stop: null, target: null }
  return [
    ...(average
      ? [
          {
            title: brokers ? 'Rata2 broker' : 'Rata2 20 hari',
            price: Math.round(average),
            color: 'average',
          } as const,
        ]
      : []),
    ...(stop ? [{ title: 'Batas rugi', price: stop, color: 'down' } as const] : []),
    ...(target ? [{ title: 'Target', price: target, color: 'up' } as const] : []),
  ]
})

const phaseDates = computed(() => {
  const candles = data.value ? getClosedCandles(data.value) : []
  const phases = getPhases(candles)
  const toDates = (phase: 'quietBuying' | 'quietSelling') =>
    getPhaseStarts(phases, phase).map((index) => candles[index]!.date)
  return { buying: toDates('quietBuying'), selling: toDates('quietSelling') }
})

const facts = computed(() => {
  if (!data.value) return []
  const { swing } = settings.value
  const summary = summarizeStock(data.value, swing, now.value)
  const { trend, relativeVolume, monthChange, lotPrice } = summary
  const averages = `rata-rata ${swing.emaFast} dan ${swing.emaSlow} hari`
  const trends = {
    up: { value: 'Naik', hint: `harga di atas ${averages}` },
    down: { value: 'Turun', hint: `harga di bawah ${averages}` },
    flat: { value: 'Mendatar', hint: 'belum jelas mau naik atau turun' },
  }
  return [
    {
      label: 'Arah harga',
      ...(trend ? trends[trend] : { value: 'Belum terbaca', hint: 'riwayat harganya kurang' }),
    },
    {
      label: 'Keramaian',
      value: relativeVolume === null ? 'Belum ada' : `${formatNumber(relativeVolume)} kali`,
      hint: `dari volume rata-rata ${swing.volumePeriod} hari`,
    },
    {
      label: 'Sebulan terakhir',
      value: monthChange === null ? 'Belum ada' : formatSignedPercent(monthChange),
      hint: 'dihitung dari 20 hari bursa',
    },
    { label: 'Modal buat 1 lot', value: formatRupiahWords(lotPrice), hint: '100 lembar saham' },
  ]
})

watch(
  () => code,
  (value) => market.load(value),
  { immediate: true },
)
market.loadIndex()
</script>

<template>
  <RouterLink :to="{ name: 'dashboard' }" class="mb-2 inline-flex min-h-11 items-center link">
    Kembali ke daftar saham
  </RouterLink>

  <div
    v-if="data && lastCandle"
    class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_26rem] xl:grid-rows-[auto_1fr]"
  >
    <div class="min-w-0">
      <div class="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h1 class="text-2xl font-extrabold tracking-tight">{{ data.code }}</h1>
          <p class="text-muted">
            {{ formatCompany(data.name)
            }}<template v-if="getSector(data.code)">, {{ getSector(data.code) }}</template>
          </p>
          <p class="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
            {{ formatRupiah(lastCandle.close) }}
          </p>
          <PriceStatus
            class="mt-2"
            :data="data"
            :now="now"
            :max-delay-minutes="settings.general.maxDelayMinutes"
          />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <WatchlistButton :code="data.code" />
          <button
            type="button"
            :disabled="isLoading"
            class="btn-outline"
            @click="market.load(code, { refresh: true })"
          >
            {{ isLoading ? 'Mengambil harga' : 'Perbarui harga' }}
          </button>
        </div>
      </div>

      <p v-if="error" role="alert" class="mt-4 font-semibold text-down">
        {{ error }} Angka di halaman ini masih dari pengambilan sebelumnya.
      </p>
    </div>

    <aside
      class="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1"
      aria-label="Analisis bandarmologi"
    >
      <NoteField
        v-if="favorites?.includes(data.code)"
        :key="data.code"
        class="mb-2"
        :code="data.code"
      />
      <BandarPanel :data="data" :insight="insight" />
    </aside>

    <div class="min-w-0">
      <section aria-labelledby="chart-title">
        <h2 id="chart-title" class="mb-3 text-xl font-bold">Grafik harga harian</h2>
        <PriceChart
          :key="theme"
          :candles="data.candles"
          :indicators="indicators"
          :ema-fast-period="periods.emaFast"
          :ema-slow-period="periods.emaSlow"
          :rsi-period="periods.rsiPeriod"
          :rsi-level="settings.swing.rsiLevel"
          :strategy-name="strategyLabels[strategy].name"
          :signal-dates="signalDates"
          :levels="levels"
          :phase-dates="phaseDates"
        />
      </section>

      <dl class="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-4 md:grid-cols-4">
        <div v-for="{ label, value, hint } in facts" :key="label">
          <dt class="text-sm text-muted">{{ label }}</dt>
          <dd>
            <span class="text-lg font-bold">{{ value }}</span>
            <span class="block text-sm text-muted">{{ hint }}</span>
          </dd>
        </div>
      </dl>

      <StrategySignal
        v-if="signal"
        v-model:strategy="strategy"
        class="mt-8"
        :code="data.code"
        :signal="signal"
        :settings="settings"
        :candle-count="data.candles.length"
        :now="now"
      />

      <div class="mt-8 border-t border-line">
        <details class="border-b border-line">
          <summary class="py-3 font-semibold text-accent hover:underline active:text-accent-strong">
            Harga {{ recentCandles.length }} hari bursa terakhir
          </summary>
          <div
            class="overflow-x-auto pb-4"
            tabindex="0"
            role="region"
            aria-label="Tabel harga harian"
          >
            <table class="w-full min-w-2xl text-right">
              <thead class="text-sm text-muted">
                <tr class="border-b border-line">
                  <th scope="col" class="py-2 text-left font-normal">Tanggal</th>
                  <th scope="col" class="py-2 font-normal">Buka</th>
                  <th scope="col" class="py-2 font-normal">Tertinggi</th>
                  <th scope="col" class="py-2 font-normal">Terendah</th>
                  <th scope="col" class="py-2 font-normal">Tutup</th>
                  <th scope="col" class="py-2 font-normal">Disesuaikan dividen</th>
                  <th scope="col" class="py-2 font-normal">Volume</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="candle in recentCandles" :key="candle.date" class="border-b border-line">
                  <th scope="row" class="py-2 text-left font-normal">
                    {{ formatDate(candle.date) }}
                  </th>
                  <td>{{ formatNumber(candle.open) }}</td>
                  <td>{{ formatNumber(candle.high) }}</td>
                  <td>{{ formatNumber(candle.low) }}</td>
                  <td class="font-semibold">{{ formatNumber(candle.close) }}</td>
                  <td>
                    {{ candle.adjClose === null ? 'Tidak ada' : formatNumber(candle.adjClose) }}
                  </td>
                  <td>{{ formatNumber(candle.volume) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>

        <details class="border-b border-line">
          <summary class="py-3 font-semibold text-accent hover:underline active:text-accent-strong">
            Dividen dan pemecahan saham, 2 tahun terakhir
          </summary>
          <div class="max-w-2xl pb-4">
            <ul v-if="data.corporateActions.length">
              <li
                v-for="action in data.corporateActions"
                :key="`${action.type}-${action.date}`"
                class="flex justify-between gap-4 border-b border-line py-2"
              >
                <span class="text-muted">{{ formatDate(action.date) }}</span>
                <span v-if="action.type === 'dividend'">
                  Dividen {{ formatRupiah(action.amount) }} per lembar
                </span>
                <span v-else>Dipecah (split) {{ action.numerator }}:{{ action.denominator }}</span>
              </li>
            </ul>
            <p v-else>{{ data.source }} tidak mencatat dividen atau pemecahan saham.</p>
            <p class="mt-3 text-sm text-muted">
              Harga sebelum pemecahan sudah disesuaikan oleh {{ data.source }}, jadi bisa berbeda
              dari harga transaksi waktu itu.
            </p>
          </div>
        </details>

        <details class="border-b border-line">
          <summary class="py-3 font-semibold text-accent hover:underline active:text-accent-strong">
            Dari mana datanya
          </summary>
          <dl class="max-w-2xl pb-4">
            <div class="flex justify-between gap-4 border-b border-line py-2">
              <dt class="text-muted">Sumber</dt>
              <dd class="text-right">{{ data.source }}, tidak resmi dan bisa terlambat</dd>
            </div>
            <div class="flex justify-between gap-4 border-b border-line py-2">
              <dt class="text-muted">Harga terakhir dari</dt>
              <dd class="text-right">{{ formatDateTime(data.marketTime) }}</dd>
            </div>
            <div class="flex justify-between gap-4 border-b border-line py-2">
              <dt class="text-muted">Diambil</dt>
              <dd class="text-right">{{ formatDateTime(data.fetchedAt) }}</dd>
            </div>
            <div class="flex justify-between gap-4 border-b border-line py-2">
              <dt class="text-muted">Hari bursa yang terbaca</dt>
              <dd class="text-right">
                {{ data.candles.length }} hari, {{ data.skippedCandles }} dilewati karena datanya
                rusak
              </dd>
            </div>
            <div
              v-if="!isCalendarVerified"
              class="flex justify-between gap-4 border-b border-line py-2"
            >
              <dt class="text-muted">Jam dan hari libur bursa</dt>
              <dd class="text-right">belum diverifikasi ke idx.co.id</dd>
            </div>
          </dl>
        </details>
      </div>
    </div>
  </div>

  <div v-else-if="error" role="alert">
    <h1 class="text-2xl font-extrabold tracking-tight">{{ code }} belum bisa ditampilkan</h1>
    <p class="mt-2 max-w-prose">{{ error }}</p>
    <button type="button" class="mt-5 btn-primary" @click="market.load(code)">Coba lagi</button>
  </div>

  <div v-else role="status" class="min-h-[40rem]">
    <h1 class="text-2xl font-extrabold tracking-tight">{{ code }}</h1>
    <p class="mt-2 text-muted">Mengambil harga 2 tahun terakhir.</p>
  </div>
</template>
