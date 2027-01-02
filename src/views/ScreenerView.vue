<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'
import { z } from 'zod'

import BsjpSchedule from '@/components/BsjpSchedule.vue'
import MarketSummary from '@/components/MarketSummary.vue'
import ScanControls from '@/components/ScanControls.vue'
import ScreenerItem from '@/components/ScreenerItem.vue'
import StrategyPicker from '@/components/StrategyPicker.vue'
import TermTips from '@/components/TermTips.vue'
import { useNow } from '@/composables/useNow'
import { usePreference } from '@/composables/usePreference'
import { useStockCodes } from '@/composables/useStockCodes'
import { useStrategyQuery } from '@/composables/useStrategyQuery'
import { getSector, sectorList } from '@/config/stocks'
import { strategyLabels } from '@/config/strategies'
import { toJakartaDate } from '@/core/market/calendar'
import { getLastSettledDate } from '@/core/market/dataStatus'
import { scoreLimits, sortRows, type ScreenerStatus, type SortKey } from '@/core/screener/screener'
import { matchesText } from '@/core/screener/stockList'
import { getBsjpWindow } from '@/core/strategies/strategies'
import { useScreenerStore } from '@/stores/screener'
import { useSettingsStore } from '@/stores/settings'
import { useWatchlistStore } from '@/stores/watchlist'
import { formatDate, formatNumber, formatRupiahWords } from '@/utils/format'

const sortOptions: Record<SortKey, string> = {
  score: 'Skor tertinggi',
  priceChange: 'Naik paling tinggi',
  relativeVolume: 'Paling ramai dari biasanya',
  averageValue: 'Paling banyak ditransaksikan',
  code: 'Kode A sampai Z',
}

const store = useScreenerStore()
const { failures } = storeToRefs(store)
const { settings } = storeToRefs(useSettingsStore())
const { codes: favorites } = storeToRefs(useWatchlistStore())
const { allCodes } = useStockCodes()
const now = useNow()
const strategy = useStrategyQuery()

const search = ref('')
const filters = usePreference(
  'tradelens.screener-filters',
  z.object({
    sector: z.string(),
    minScore: z.number().or(z.literal('')),
    sortKey: z.enum(Object.keys(sortOptions) as SortKey[]),
    isFavoriteOnly: z.boolean().default(false),
  }),
  { sector: '', minScore: '', sortKey: 'score', isFavoriteOnly: false },
)

const codes = computed(() => allCodes.value ?? [])
const settledDate = computed(() => getLastSettledDate(now.value))
const isClosed = computed(
  () => strategy.value === 'bsjp' && now.value < getBsjpWindow(settings.value, now.value).start,
)
const evaluatedAt = computed(() =>
  strategy.value === 'bsjp'
    ? `harga sementara ${formatDate(toJakartaDate(now.value))}`
    : `harga penutupan ${formatDate(settledDate.value)}`,
)
const isScanned = computed(() => allCodes.value !== null && store.hasScanned(codes.value))
const rows = computed(() =>
  isScanned.value ? store.getRows(strategy.value, codes.value, now.value) : [],
)
const evaluatedCount = computed(() => rows.value.filter(({ signal }) => signal).length)
const metCount = computed(() => rows.value.filter(({ status }) => status === 'met').length)
const failureByCode = computed(
  () => new Map(failures.value.map(({ code, message }) => [code, message])),
)

const sectors = computed(() =>
  [...new Set(codes.value.flatMap((code) => getSector(code) ?? []))].sort(),
)
const isFiltered = computed(() => {
  const { sector, minScore, isFavoriteOnly } = filters.value
  return Boolean(search.value.trim() || sector || minScore || isFavoriteOnly)
})
// A filter remembered from the last visit has to be visible, or the missing stocks look like a bug.
const isFilterOpen = ref(isFiltered.value)
const visibleRows = computed(() => {
  const { sector, minScore, sortKey, isFavoriteOnly } = filters.value
  const matching = rows.value.filter(
    ({ code, data, score }) =>
      matchesText(search.value, code, data?.name) &&
      (!sector || getSector(code) === sector) &&
      (!minScore || (score ?? 0) >= minScore) &&
      (!isFavoriteOnly || favorites.value?.includes(code)),
  )
  return sortRows(matching, sortKey)
})

const groups = computed(() => {
  const strongClose =
    'Trennya sudah bagus. Tinggal tunggu harga ditutup dekat titik tertingginya dan volumenya ramai.'
  const waitingFor = {
    swing: `Trennya sudah naik. Tinggal tunggu RSI naik melewati ${formatNumber(settings.value.swing.rsiLevel)} dengan volume yang ramai.`,
    bpjs: strongClose,
    bsjp: strongClose,
  }
  const descriptions: {
    status: ScreenerStatus
    title: string
    detail: string
    isMain?: boolean
  }[] = [
    { status: 'met', title: 'Cocok', detail: 'Semua syaratnya terpenuhi.', isMain: true },
    {
      status: 'watch',
      title: 'Hampir cocok',
      detail: waitingFor[strategy.value],
      isMain: true,
    },
    {
      status: 'unmet',
      title: 'Belum cocok',
      detail: 'Masih ada syarat penting yang belum terpenuhi, walaupun skornya bisa saja tinggi.',
    },
    {
      status: 'insufficient',
      title: 'Riwayatnya kurang',
      detail: 'Saham ini belum cukup lama tercatat untuk dihitung.',
    },
    {
      status: 'unavailable',
      title: 'Harganya belum ada',
      detail: 'Harga terbaru belum masuk, jadi sinyalnya belum dihitung.',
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
  filters.value = { ...filters.value, sector: '', minScore: '', isFavoriteOnly: false }
}
</script>

<template>
  <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">Sinyal beli</h1>
  <p class="mt-2 mb-5 max-w-prose text-muted">
    Pilih cara tradingnya, lalu lihat saham mana yang syaratnya sudah terpenuhi.
  </p>
  <StrategyPicker v-model="strategy" />

  <ScanControls v-if="allCodes" class="mt-3" :codes="codes" />

  <section v-if="isClosed" class="mt-4 hero" aria-labelledby="closed-title">
    <h2 id="closed-title" class="text-2xl font-extrabold tracking-tight sm:text-3xl">
      Belum waktunya
    </h2>
    <BsjpSchedule class="mt-2" :settings :now />
  </section>

  <template v-else-if="isScanned">
    <section class="mt-4 hero" aria-labelledby="result-title">
      <h2 id="result-title" class="text-2xl font-extrabold tracking-tight sm:text-3xl">
        <template v-if="metCount">{{ metCount }} saham cocok</template>
        <template v-else-if="evaluatedCount">Belum ada yang cocok</template>
        <template v-else>Belum bisa dihitung</template>
      </h2>
      <p class="mt-2 max-w-prose">
        <template v-if="metCount">
          Dari {{ evaluatedCount }} saham yang dicek dengan {{ evaluatedAt }}. Cocok bukan berarti
          pasti untung, jadi lihat dulu hasil
          <RouterLink
            :to="{ name: 'backtest', query: { strategi: strategy } }"
            class="font-semibold underline underline-offset-4 active:no-underline"
            >uji strateginya</RouterLink
          >.
        </template>
        <template v-else-if="evaluatedCount">
          {{ evaluatedCount }} saham sudah dicek dengan {{ evaluatedAt }}, belum ada yang memenuhi
          semua syarat {{ strategyLabels[strategy].name }}. Lebih baik tunggu daripada memaksakan
          beli.
        </template>
        <template v-else>
          Belum ada saham yang harganya cukup lengkap dan terbaru. Coba perbarui harganya.
        </template>
      </p>
    </section>

    <button
      type="button"
      aria-controls="screener-filters"
      :aria-expanded="isFilterOpen"
      class="mt-4 btn-outline"
      @click="isFilterOpen = !isFilterOpen"
    >
      {{ isFilterOpen ? 'Tutup filter' : 'Filter dan urutkan' }}
    </button>
    <form
      v-show="isFilterOpen"
      id="screener-filters"
      class="mt-3 grid items-end gap-3 sm:grid-cols-2 md:grid-cols-[1.3fr_1fr_8rem_1.2fr]"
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
          class="mt-1 field"
        />
      </div>
      <div>
        <label for="screener-sector" class="block text-sm text-muted">Bidang usaha</label>
        <select id="screener-sector" v-model="filters.sector" class="mt-1 field">
          <option value="">Semua</option>
          <option v-for="name in sectors" :key="name" :value="name">{{ name }}</option>
        </select>
      </div>
      <div>
        <label for="screener-score" class="block text-sm text-muted">Skor minimal</label>
        <input
          id="screener-score"
          v-model.number="filters.minScore"
          type="number"
          min="0"
          max="100"
          inputmode="numeric"
          class="mt-1 field"
        />
      </div>
      <div>
        <label for="screener-sort" class="block text-sm text-muted">Urutkan dari</label>
        <select id="screener-sort" v-model="filters.sortKey" class="mt-1 field">
          <option v-for="(label, key) in sortOptions" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
      <label class="col-span-full flex min-h-11 cursor-pointer items-center gap-2">
        <input v-model="filters.isFavoriteOnly" type="checkbox" class="size-5 accent-accent" />
        Favoritku saja
      </label>
    </form>

    <div v-if="!visibleRows.length" class="mt-4 panel">
      <p>Tidak ada saham yang cocok dengan pencarian dan filter ini.</p>
      <button type="button" class="mt-3 btn-outline" @click="clearFilters">Hapus filter</button>
    </div>

    <details
      v-for="group in groups"
      :key="`${group.status}-${isFiltered}`"
      :open="group.isMain || isFiltered || !groups.some(({ isMain }) => isMain)"
      class="mt-4"
    >
      <summary class="py-2.5 text-lg font-bold hover:text-accent">
        <h3 class="inline">{{ group.title }}, {{ group.rows.length }} saham</h3>
      </summary>
      <p class="mb-3 max-w-prose text-muted">{{ group.detail }}</p>
      <ul class="rounded-2xl border border-line bg-surface">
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
    </details>

    <MarketSummary
      class="mt-8"
      :date="settledDate"
      :is-filter-active="settings.general.rejectBearishMarket"
    />

    <details class="mt-4 max-w-prose">
      <summary class="py-2.5 font-bold hover:text-accent">Cara menghitung skor</summary>
      <p class="mt-1">
        Skor 0 sampai 100 cuma dipakai untuk mengurutkan. Skor bukan peluang untung, dan pembagian
        nilainya belum pernah diuji. Kamu bisa mengubahnya di
        <RouterLink :to="{ name: 'settings' }" class="link">Pengaturan</RouterLink>.
      </p>
      <ul class="mt-2 list-disc space-y-1 pl-5">
        <li>
          Tren harga: makin jauh di atas rata-rata
          {{ strategy === 'swing' ? settings.swing.emaSlow : settings[strategy].emaPeriod }} hari
          makin tinggi, penuh di {{ scoreLimits.trendAtrDistance }} kali gerak hariannya.
        </li>
        <li>Tenaga beli: penuh kalau RSI naik {{ scoreLimits.rsiRise }} poin dalam sehari.</li>
        <li>Keramaian: penuh kalau volumenya {{ scoreLimits.relativeVolume }} kali rata-rata.</li>
        <li>
          Gampang dijual lagi: penuh kalau transaksinya rata-rata
          {{ formatRupiahWords(scoreLimits.averageValue) }} per hari.
        </li>
        <li>Arah IHSG: penuh saat naik, setengah saat mendatar, nol saat turun.</li>
        <li>
          Syarat yang terpenuhi: makin banyak syarat {{ strategyLabels[strategy].name }} yang
          terpenuhi, makin tinggi.
        </li>
      </ul>
      <p v-if="!sectorList.verified" class="mt-3 text-sm text-muted">
        Bidang usaha dan hari libur bursa belum diverifikasi ke idx.co.id.
      </p>
    </details>
    <TermTips class="mt-4" :names="['ihsg', 'ema', 'rsi', 'atr', 'ara']" />
  </template>
</template>
