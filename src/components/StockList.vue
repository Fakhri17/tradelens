<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, useRouter } from 'vue-router'
import { z } from 'zod'

import { useNow } from '@/composables/useNow'
import { usePreference } from '@/composables/usePreference'
import { allStocks, getSector, lq45 } from '@/config/stocks'
import {
  filterStocks,
  listLimits,
  quickFilters,
  sortStocks,
  stockSorts,
  summarizeQuote,
  summarizeStock,
  toggleQuickFilter,
  type QuickFilter,
  type StockRow,
  type StockSort,
} from '@/core/screener/stockList'
import { stockCodeSchema } from '@/schemas/market'
import { useScreenerStore } from '@/stores/screener'
import { useSettingsStore } from '@/stores/settings'
import { useWatchlistStore } from '@/stores/watchlist'
import { formatDate, formatNumber } from '@/utils/format'
import ScanControls from './ScanControls.vue'
import ShowMore from './ShowMore.vue'
import StockListItem from './StockListItem.vue'

// Only the scanned codes have volumes and signals. The home page lists every other stock too.
const { scannedCodes, page } = defineProps<{
  scannedCodes: string[]
  page: 'home' | 'favorites'
}>()

const quickLabels: Record<QuickFilter, { label: string; hint: string }> = {
  up: { label: 'Lagi naik', hint: 'harganya naik dibanding hari bursa sebelumnya' },
  down: { label: 'Lagi turun', hint: 'harganya turun dibanding hari bursa sebelumnya' },
  busy: {
    label: 'Lagi ramai',
    hint: `volumenya minimal ${formatNumber(listLimits.busyVolume)} kali dari biasanya, baru dihitung untuk LQ45 dan favoritmu`,
  },
  uptrend: {
    label: 'Tren naik',
    hint: 'harganya di atas rata-rata jangka pendek dan jangka panjangnya',
  },
  oversold: {
    label: 'Turun banyak',
    hint: `RSI ${listLimits.oversoldRsi} ke bawah, bisa berbalik naik, bisa juga lanjut turun`,
  },
  signal: {
    label: 'Ada sinyal',
    hint: 'memenuhi semua syarat Swing, BPJS, atau BSJP, baru dihitung untuk LQ45 dan favoritmu',
  },
  lq45: { label: 'LQ45', hint: `${lq45.codes.length} saham besar yang ramai diperdagangkan` },
  favorite: { label: 'Favoritku', hint: 'saham yang kamu simpan' },
}

const sortLabels: Record<StockSort, string> = {
  value: 'Transaksi terbesar',
  rise: 'Naik paling tinggi',
  fall: 'Turun paling dalam',
  busy: 'Paling ramai dari biasanya',
  cheap: 'Harga termurah',
  code: 'Kode A sampai Z',
}

const lotBudgets = [
  { value: 100_000, label: 'Sampai Rp 100 ribu' },
  { value: 500_000, label: 'Sampai Rp 500 ribu' },
  { value: 1_000_000, label: 'Sampai Rp 1 juta' },
]

const PAGE_SIZE = 50

const router = useRouter()
const store = useScreenerStore()
const { stocks, failures, progress, quotes, quotesError, areQuotesLoading } = storeToRefs(store)
const { settings } = storeToRefs(useSettingsStore())
const { codes: favorites } = storeToRefs(useWatchlistStore())
const now = useNow()

const text = ref('')
const filters = usePreference(
  `tradelens.${page}-stock-filters`,
  z.object({
    quick: z.array(z.enum(quickFilters)),
    sector: z.string(),
    maxLotPrice: z.number().or(z.literal('')),
    sort: z.enum(stockSorts),
  }),
  { quick: [], sector: '', maxLotPrice: '', sort: 'value' },
)

const isMoreOpen = ref(false)
const moreCount = computed(
  () => [filters.value.sector, filters.value.maxLotPrice].filter(Boolean).length,
)

const isHome = page === 'home'
const codes = computed(() =>
  isHome ? [...new Set([...allStocks.codes, ...scannedCodes])] : scannedCodes,
)
const isScanned = computed(() => store.hasScanned(scannedCodes))
const signals = computed(() => (isScanned.value ? store.getSignals(scannedCodes, now.value) : []))
const quoteSummaries = computed(
  () =>
    new Map(
      [...quotes.value.values()].map((quote) => [
        quote.code,
        summarizeQuote(quote, settings.value.swing, now.value),
      ]),
    ),
)
const rows = computed(() =>
  codes.value.map((code): StockRow => {
    const data = stocks.value.get(code)
    return {
      code,
      sector: getSector(code),
      summary: data
        ? summarizeStock(data, settings.value.swing, now.value)
        : (quoteSummaries.value.get(code) ?? null),
      signals: signals.value
        .filter((signal) => signal.code === code)
        .map((found) => found.strategy),
      isLq45: lq45.codes.includes(code),
      isFavorite: favorites.value?.includes(code) ?? false,
    }
  }),
)

const search = (quick: QuickFilter[]) =>
  filterStocks(rows.value, { ...filters.value, text: text.value, quick })

// Without the full list, prices arrive one by one. Sorting by them would keep moving the rows.
const isSortable = computed(() => isScanned.value || quotes.value.size > 0)
const visibleRows = computed(() =>
  sortStocks(
    search(filters.value.quick),
    isSortable.value ? filters.value.sort : 'code',
    text.value,
  ),
)
const shownCount = ref(PAGE_SIZE)
watch([filters, text], () => (shownCount.value = PAGE_SIZE), { deep: true })
const chips = computed(() => {
  const { quick } = filters.value
  return quickFilters
    .filter((name) => isHome || !['favorite', 'lq45'].includes(name))
    .map((name) => ({
      name,
      ...quickLabels[name],
      isActive: quick.includes(name),
      count: search(quick.includes(name) ? quick : toggleQuickFilter(quick, name)).length,
    }))
})
const activeChips = computed(() => chips.value.filter(({ isActive }) => isActive))
const sectors = computed(() =>
  [...new Set(codes.value.flatMap((code) => getSector(code) ?? []))].sort(),
)
const failureByCode = computed(
  () => new Map(failures.value.map(({ code, message }) => [code, message])),
)

const latest = computed(() => {
  const data = scannedCodes.flatMap((code) => stocks.value.get(code) ?? [])
  const isMoving = data.some(({ isLastCandleProvisional }) => isLastCandleProvisional)
  const date = data
    .map(({ candles }) => candles.at(-1)!.date)
    .sort()
    .at(-1)
  return date ? { date: formatDate(date), isMoving } : null
})

const unlistedCode = computed(() => {
  const code = stockCodeSchema.safeParse(text.value).data
  return code && !codes.value.includes(code) ? code : null
})

function clearFilters() {
  text.value = ''
  filters.value = { ...filters.value, quick: [], sector: '', maxLotPrice: '' }
}

function openFirst() {
  const code = text.value.trim() ? (visibleRows.value[0]?.code ?? unlistedCode.value) : null
  if (code) router.push({ name: 'stock', params: { kode: code } })
}

if (isHome) store.loadQuotes()

const chipClass =
  'flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-muted bg-surface px-3 font-semibold hover:border-accent hover:text-accent active:bg-soft aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent'
</script>

<template>
  <div>
    <div
      class="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
      role="group"
      aria-label="Filter cepat"
    >
      <button
        type="button"
        :aria-pressed="!filters.quick.length"
        :class="chipClass"
        @click="filters.quick = []"
      >
        Semua
      </button>
      <button
        v-for="{ name, label, isActive, count } in chips"
        :key="name"
        type="button"
        :aria-pressed="isActive"
        :class="chipClass"
        @click="filters.quick = toggleQuickFilter(filters.quick, name)"
      >
        {{ label }}
        <span class="font-normal">{{ count }}</span>
      </button>
    </div>
    <p v-for="{ name, label, hint } in activeChips" :key="name" class="mt-1 text-sm text-muted">
      <strong>{{ label }}</strong>: {{ hint }}.
    </p>

    <form
      class="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 md:mt-4 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]"
      role="search"
      @submit.prevent="openFirst"
    >
      <div>
        <label for="stock-search" class="block text-sm text-muted">Cari kode atau nama</label>
        <input
          id="stock-search"
          v-model="text"
          type="search"
          placeholder="BBCA atau telkom"
          autocomplete="off"
          spellcheck="false"
          class="mt-1 field placeholder:text-muted"
        />
      </div>
      <button
        type="button"
        aria-controls="stock-more-filters"
        :aria-expanded="isMoreOpen"
        class="btn-outline md:hidden"
        @click="isMoreOpen = !isMoreOpen"
      >
        {{ isMoreOpen ? 'Tutup' : 'Filter lain' }}{{ moreCount ? ` (${moreCount})` : '' }}
      </button>
      <div
        id="stock-more-filters"
        class="col-span-full grid-cols-2 gap-3 md:contents"
        :class="isMoreOpen ? 'grid' : 'hidden'"
      >
        <div>
          <label for="stock-sector" class="block text-sm text-muted">Bidang usaha</label>
          <select id="stock-sector" v-model="filters.sector" class="mt-1 field">
            <option value="">Semua</option>
            <option v-for="name in sectors" :key="name" :value="name">{{ name }}</option>
          </select>
        </div>
        <div>
          <label for="stock-budget" class="block text-sm text-muted">Modal buat 1 lot</label>
          <select id="stock-budget" v-model="filters.maxLotPrice" class="mt-1 field">
            <option value="">Berapa saja</option>
            <option v-for="{ value, label } in lotBudgets" :key="value" :value="value">
              {{ label }}
            </option>
          </select>
        </div>
        <div class="max-md:col-span-full">
          <label for="stock-sort" class="block text-sm text-muted">Urutkan dari</label>
          <select id="stock-sort" v-model="filters.sort" class="mt-1 field">
            <option v-for="(label, key) in sortLabels" :key="key" :value="key">{{ label }}</option>
          </select>
        </div>
      </div>
    </form>

    <div class="mt-3 mb-2 flex flex-wrap items-center justify-between gap-x-6 md:mt-5">
      <h2 class="text-lg font-bold" aria-live="polite">{{ visibleRows.length }} saham</h2>
      <ScanControls :codes="scannedCodes" @refresh="isHome && store.loadQuotes({ refresh: true })">
        <p v-if="latest" class="text-sm text-muted">
          {{
            latest.isMoving
              ? `Harga ${latest.date}, masih bergerak`
              : `Harga penutupan ${latest.date}`
          }}
        </p>
      </ScanControls>
    </div>

    <p v-if="isHome && quotesError" role="alert" class="mb-3 font-semibold text-down">
      Harga saham di luar LQ45 dan favoritmu belum bisa diambil. {{ quotesError }}
    </p>

    <ul v-if="visibleRows.length" class="overflow-hidden rounded-2xl border border-line bg-surface">
      <StockListItem
        v-for="row in visibleRows.slice(0, shownCount)"
        :key="row.code"
        :row="row"
        :failure="failureByCode.get(row.code)"
        :is-loading="areQuotesLoading || (progress !== null && scannedCodes.includes(row.code))"
      />
    </ul>
    <div v-else class="panel">
      <template v-if="unlistedCode">
        <p>{{ unlistedCode }} tidak ada di daftar ini, tapi halamannya tetap bisa dibuka.</p>
        <RouterLink
          :to="{ name: 'stock', params: { kode: unlistedCode } }"
          class="mt-3 btn-primary"
        >
          Buka {{ unlistedCode }}
        </RouterLink>
      </template>
      <template v-else>
        <p>Tidak ada saham yang cocok dengan semua pilihanmu. Coba kurangi filternya.</p>
        <button type="button" class="mt-3 btn-outline" @click="clearFilters">Hapus filter</button>
      </template>
    </div>
    <ShowMore v-model="shownCount" class="mt-2" :total="visibleRows.length" />
  </div>
</template>
