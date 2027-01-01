<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import { useNow } from '@/composables/useNow'
import { useStrategyQuery } from '@/composables/useStrategyQuery'
import { getSector, sectorList } from '@/config/stocks'
import { strategyLabels } from '@/config/strategies'
import { toJakartaDate } from '@/core/market/calendar'
import { getLastSettledDate } from '@/core/market/dataStatus'
import {
  scoreLimits,
  screenStock,
  sortRows,
  type ScreenerStatus,
  type SortKey,
} from '@/core/screener/screener'
import { getBsjpWindow } from '@/core/strategies/strategies'
import { useMarketStore } from '@/stores/market'
import { useScreenerStore } from '@/stores/screener'
import { useSettingsStore } from '@/stores/settings'
import { formatDate, formatNumber, formatRupiahWords } from '@/utils/format'
import BsjpSchedule from './BsjpSchedule.vue'
import MarketSummary from './MarketSummary.vue'
import ScreenerItem from './ScreenerItem.vue'
import StrategyPicker from './StrategyPicker.vue'

const { codes } = defineProps<{ codes: string[] }>()

const sortOptions: Record<SortKey, string> = {
  score: 'Skor tertinggi',
  priceChange: 'Kenaikan harga tertinggi',
  relativeVolume: 'Volume paling ramai',
  averageValue: 'Nilai transaksi terbesar',
  code: 'Kode A sampai Z',
}

const store = useScreenerStore()
const { stocks, failures, progress } = storeToRefs(store)
const { conditions } = storeToRefs(useMarketStore())
const { settings } = storeToRefs(useSettingsStore())
const now = useNow()
const strategy = useStrategyQuery()

const search = ref('')
const sector = ref('')
const minScore = ref<number | ''>('')
const sortKey = ref<SortKey>('score')

const settledDate = computed(() => getLastSettledDate(now.value))
const isClosed = computed(
  () => strategy.value === 'bsjp' && now.value < getBsjpWindow(settings.value, now.value).start,
)
const evaluatedAt = computed(() =>
  strategy.value === 'bsjp'
    ? `data sementara ${formatDate(toJakartaDate(now.value))}`
    : `penutupan ${formatDate(settledDate.value)}`,
)
const isScanned = computed(() => codes.every((code) => stocks.value.has(code)))
const rows = computed(() => {
  if (!isScanned.value) return []
  return codes.map((code) =>
    screenStock(
      strategy.value,
      code,
      stocks.value.get(code) ?? null,
      settings.value,
      conditions.value,
      now.value,
    ),
  )
})
const evaluatedCount = computed(() => rows.value.filter(({ signal }) => signal).length)
const metCount = computed(() => rows.value.filter(({ status }) => status === 'met').length)
const failureByCode = computed(
  () => new Map(failures.value.map(({ code, message }) => [code, message])),
)
const failedCodes = computed(() => codes.filter((code) => failureByCode.value.has(code)))

const sectors = computed(() => [...new Set(codes.map((code) => getSector(code) ?? ''))].sort())
const visibleRows = computed(() => {
  const text = search.value.trim().toLowerCase()
  const matching = rows.value.filter(
    ({ code, data, score }) =>
      `${code} ${data?.name ?? ''}`.toLowerCase().includes(text) &&
      (!sector.value || getSector(code) === sector.value) &&
      (!minScore.value || (score ?? 0) >= minScore.value),
  )
  return sortRows(matching, sortKey.value)
})

const groups = computed(() => {
  const strongClose =
    'syarat lain belum. Sinyal muncul kalau harga tutup dekat harga tertinggi hari itu dengan volume yang ramai.'
  const waitingFor = {
    swing: `RSI masih di bawah ${formatNumber(settings.value.swing.rsiLevel)}. Sinyal muncul kalau RSI naik melewatinya dengan volume yang cukup.`,
    bpjs: strongClose,
    bsjp: strongClose,
  }
  const descriptions: { status: ScreenerStatus; title: string; detail: string }[] = [
    { status: 'met', title: 'Memenuhi kriteria', detail: 'Semua syarat lolos.' },
    {
      status: 'watch',
      title: 'Layak dipantau',
      detail: `Tren dan likuiditas lolos, tapi ${waitingFor[strategy.value]}`,
    },
    {
      status: 'unmet',
      title: 'Tidak memenuhi kriteria',
      detail: 'Ada syarat yang gagal. Skor tinggi tidak mengubah ini.',
    },
    {
      status: 'insufficient',
      title: 'Data tidak mencukupi',
      detail: 'Riwayat harganya terlalu pendek untuk dihitung.',
    },
    {
      status: 'unavailable',
      title: 'Data tidak tersedia',
      detail: 'Harga terbaru belum ada, jadi sinyal tidak dihitung.',
    },
  ]
  return descriptions
    .map((group) => ({
      ...group,
      rows: visibleRows.value.filter(({ status }) => status === group.status),
    }))
    .filter((group) => group.rows.length)
})

function clearFilters() {
  search.value = ''
  sector.value = ''
  minScore.value = ''
}

store.scan(codes)
onBeforeUnmount(store.cancel)
</script>

<template>
  <div>
    <StrategyPicker v-model="strategy" class="mb-4" />
    <div class="min-h-19">
      <div v-if="progress">
        <label for="scan-progress">
          Mengambil harga, {{ progress.done }} dari {{ progress.total }} saham selesai.
        </label>
        <div class="mt-2 flex flex-wrap items-center gap-4">
          <progress
            id="scan-progress"
            :value="progress.done"
            :max="progress.total"
            class="h-3 w-64 max-w-full accent-accent"
          ></progress>
          <button
            type="button"
            class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-white active:bg-accent-strong"
            @click="store.cancel"
          >
            Batalkan
          </button>
        </div>
      </div>
      <button
        v-else
        type="button"
        class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-white active:bg-accent-strong"
        @click="store.scan(codes, { refresh: isScanned })"
      >
        {{ isScanned ? 'Muat ulang data' : `Periksa ${codes.length} saham` }}
      </button>
    </div>
    <p role="status" class="sr-only">
      {{ progress ? 'Mengambil harga saham.' : isScanned ? 'Pemeriksaan selesai.' : '' }}
    </p>

    <section v-if="isClosed" class="mt-4" aria-labelledby="closed-title">
      <h2 id="closed-title" class="text-5xl font-bold tracking-tight">Belum waktunya</h2>
      <BsjpSchedule class="mt-2" :settings :now />
    </section>

    <template v-else-if="isScanned">
      <p v-if="failedCodes.length && !progress" role="alert" class="mt-4 font-semibold text-down">
        Data {{ failedCodes.length }} saham gagal diambil: {{ failedCodes.join(', ') }}. Yang data
        sebelumnya masih berlaku tetap dihitung. Tekan Muat ulang data untuk mencoba lagi.
      </p>

      <section class="mt-4" aria-labelledby="result-title">
        <h2 id="result-title" class="text-5xl font-bold tracking-tight">
          <template v-if="metCount">{{ metCount }} saham</template>
          <template v-else-if="evaluatedCount">NO TRADE</template>
          <template v-else>Belum ada hasil</template>
        </h2>
        <p class="mt-2 max-w-prose">
          <template v-if="metCount">
            Memenuhi semua syarat {{ strategyLabels[strategy].name }} pada {{ evaluatedAt }}, dari
            {{ evaluatedCount }} saham yang bisa dihitung.
          </template>
          <template v-else-if="evaluatedCount">
            Tidak ada kandidat. Dari {{ evaluatedCount }} saham yang bisa dihitung, tidak ada yang
            memenuhi semua syarat {{ strategyLabels[strategy].name }} pada {{ evaluatedAt }}.
          </template>
          <template v-else>
            Tidak ada saham yang datanya cukup dan terbaru, jadi belum bisa disimpulkan.
          </template>
        </p>
        <p v-if="metCount" class="mt-2 max-w-prose">
          Memenuhi kriteria bukan berarti akan untung. Lihat hasil uji aturannya di
          <RouterLink
            :to="{ name: 'backtest', query: { strategi: strategy } }"
            class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
            >Backtest</RouterLink
          >
          sebelum memakai sinyal ini.
        </p>
      </section>

      <MarketSummary
        class="mt-8"
        :date="settledDate"
        :is-filter-active="settings.general.rejectBearishMarket"
      />

      <form
        class="mt-10 grid gap-4 border-y border-line py-4 sm:grid-cols-2 md:grid-cols-[1fr_1fr_8rem_1fr]"
        role="search"
        @submit.prevent
      >
        <div>
          <label for="screener-search" class="block text-sm text-muted">Cari kode atau nama</label>
          <input
            id="screener-search"
            v-model="search"
            type="search"
            autocomplete="off"
            spellcheck="false"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          />
        </div>
        <div>
          <label for="screener-sector" class="block text-sm text-muted">Sektor</label>
          <select
            id="screener-sector"
            v-model="sector"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          >
            <option value="">Semua sektor</option>
            <option v-for="name in sectors.filter(Boolean)" :key="name" :value="name">
              {{ name }}
            </option>
          </select>
        </div>
        <div>
          <label for="screener-score" class="block text-sm text-muted">Skor minimal</label>
          <input
            id="screener-score"
            v-model.number="minScore"
            type="number"
            min="0"
            max="100"
            inputmode="numeric"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          />
        </div>
        <div>
          <label for="screener-sort" class="block text-sm text-muted">Urutkan</label>
          <select
            id="screener-sort"
            v-model="sortKey"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          >
            <option v-for="(label, key) in sortOptions" :key="key" :value="key">{{ label }}</option>
          </select>
        </div>
      </form>

      <div v-if="!visibleRows.length" class="mt-8">
        <p>Tidak ada saham yang cocok dengan pencarian dan filter ini.</p>
        <button
          type="button"
          class="h-11 font-semibold text-accent underline hover:text-accent-strong active:no-underline"
          @click="clearFilters"
        >
          Hapus filter
        </button>
      </div>

      <section
        v-for="group in groups"
        :key="group.status"
        class="mt-8"
        :aria-labelledby="`group-${group.status}`"
      >
        <h3 :id="`group-${group.status}`" class="text-lg font-bold">
          {{ group.title }}, {{ group.rows.length }} saham
        </h3>
        <p class="max-w-prose text-sm text-muted">{{ group.detail }}</p>
        <ul class="mt-3 border-t border-line">
          <ScreenerItem
            v-for="row in group.rows"
            :key="row.code"
            :strategy="strategy"
            :row="row"
            :settings="settings"
            :failure="failureByCode.get(row.code)"
            :now="now"
          />
        </ul>
      </section>

      <section class="mt-10 max-w-prose" aria-labelledby="score-title">
        <h2 id="score-title" class="text-lg font-bold">Cara hitung skor</h2>
        <p class="mt-2">
          Skor 0 sampai 100 hanya untuk mengurutkan. Skor bukan peluang untung, dan bobotnya belum
          diuji lewat backtest. Ubah bobotnya di
          <RouterLink
            :to="{ name: 'settings' }"
            class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
            >Pengaturan</RouterLink
          >.
        </p>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>
            Tren penuh kalau harga di atas EMA
            {{ strategy === 'swing' ? settings.swing.emaSlow : settings[strategy].emaPeriod }}
            sejauh {{ scoreLimits.trendAtrDistance }} kali ATR.
          </li>
          <li>Momentum penuh kalau RSI naik {{ scoreLimits.rsiRise }} poin dalam sehari.</li>
          <li>
            Volume mulai dihitung di atas rata-rata, dan penuh di
            {{ scoreLimits.relativeVolume }} kali rata-rata.
          </li>
          <li>
            Likuiditas penuh kalau nilai transaksi rata-rata
            {{ formatRupiahWords(scoreLimits.averageValue) }} per hari.
          </li>
          <li>Kondisi pasar penuh saat IHSG Bullish, setengah saat Sideways, nol saat Bearish.</li>
          <li>
            Kualitas sinyal sesuai porsi syarat {{ strategyLabels[strategy].name }} yang lolos.
          </li>
        </ul>
        <p v-if="!sectorList.verified" class="mt-3 text-sm text-muted">
          Sektor saham dan hari libur bursa BELUM DIVERIFIKASI ke idx.co.id. Harga dari Yahoo
          Finance, tidak resmi dan bisa tertunda.
        </p>
      </section>
    </template>

    <p v-else-if="!progress" class="mt-6">Pemeriksaan dibatalkan, jadi belum ada hasil.</p>
  </div>
</template>
