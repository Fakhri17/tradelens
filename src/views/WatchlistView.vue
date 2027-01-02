<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import BandarPanel from '@/components/BandarPanel.vue'
import NoteField from '@/components/NoteField.vue'
import ScanControls from '@/components/ScanControls.vue'
import WatchlistTable, { type WatchlistRow } from '@/components/WatchlistTable.vue'
import { useInsight } from '@/composables/useInsight'
import { useNow } from '@/composables/useNow'
import { useStockCodes } from '@/composables/useStockCodes'
import type { Stance } from '@/core/flow/verdict'
import { nextTradingDay } from '@/core/market/calendar'
import { getLastSettledDate } from '@/core/market/dataStatus'
import { useMarketStore } from '@/stores/market'
import { useScreenerStore } from '@/stores/screener'
import { useWatchlistStore } from '@/stores/watchlist'
import { formatCompany, formatCondition, formatDate } from '@/utils/format'

const stanceOrder: Stance[] = ['ready', 'wait', 'avoid']

const { stocks, failures, progress } = storeToRefs(useScreenerStore())
const { codes, notes } = storeToRefs(useWatchlistStore())
const { conditions } = storeToRefs(useMarketStore())
const { favorites } = useStockCodes()
const analyze = useInsight()
const now = useNow()

const settledDate = computed(() => getLastSettledDate(now.value))
const condition = computed(() => conditions.value.get(settledDate.value)?.condition ?? 'unknown')

const rankOf = ({ insight }: WatchlistRow) =>
  insight
    ? stanceOrder.indexOf(insight.stance) - (insight.flow?.strength ?? 0) / 10
    : stanceOrder.length + 1

const rows = computed(() =>
  (favorites.value ?? [])
    .map((code): WatchlistRow => {
      const data = stocks.value.get(code) ?? null
      const insight = data && analyze(data, 'swing', now.value)
      const failure = failures.value.find((failed) => failed.code === code)?.message
      const old = data && `Harga lama, terakhir ${formatDate(data.candles.at(-1)!.date)}.`
      return {
        code,
        data,
        insight,
        note: notes.value.get(code),
        problem:
          progress.value && !data ? 'Mengambil harga' : (failure ?? old ?? 'Harganya belum ada.'),
      }
    })
    .sort((a, b) => rankOf(a) - rankOf(b) || a.code.localeCompare(b.code)),
)

const chosenCode = ref<string | null>(null)
const selected = computed({
  get: () => chosenCode.value ?? rows.value.find(({ data }) => data)?.code ?? null,
  set: (code) => (chosenCode.value = code),
})
const selectedRow = computed(() => rows.value.find(({ code }) => code === selected.value))
</script>

<template>
  <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">Favorit</h1>

  <div
    v-if="favorites?.length"
    class="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]"
  >
    <section class="rounded-xl border border-line bg-surface" aria-labelledby="watchlist-title">
      <div class="border-b border-line px-4 py-2">
        <h2 id="watchlist-title" class="pt-1 font-bold">
          Rencana buat {{ formatDate(nextTradingDay(settledDate)) }}
        </h2>
        <ScanControls :codes="favorites">
          <p class="text-sm text-muted">
            Dari harga penutupan {{ formatDate(settledDate) }}, dinilai dengan syarat Swing. IHSG
            {{ formatCondition(condition) }}.
          </p>
        </ScanControls>
      </div>
      <WatchlistTable v-model:selected="selected" :rows="rows" />
    </section>

    <aside v-if="selectedRow?.data" class="max-xl:hidden" aria-label="Analisis saham terpilih">
      <div class="mb-3 flex items-baseline justify-between gap-4">
        <p class="truncate">
          <strong class="text-xl">{{ selectedRow.code }}</strong>
          <span class="ml-2 text-muted">{{ formatCompany(selectedRow.data.name) }}</span>
        </p>
        <RouterLink
          :to="{ name: 'stock', params: { kode: selectedRow.code } }"
          class="shrink-0 link"
          >Buka grafik</RouterLink
        >
      </div>
      <NoteField
        v-if="codes?.includes(selectedRow.code)"
        :key="selectedRow.code"
        class="mb-2"
        :code="selectedRow.code"
      />
      <BandarPanel :data="selectedRow.data" :insight="selectedRow.insight" />
    </aside>
  </div>

  <div v-else-if="favorites" class="mt-4 panel max-w-prose">
    <p>
      Belum ada saham favorit. Tekan tanda pembatas buku di samping nama saham untuk menyimpannya,
      nanti tiap saham dapat kesimpulan dan rencananya di sini.
    </p>
    <RouterLink :to="{ name: 'dashboard' }" class="mt-4 btn-primary">Pilih dari daftar</RouterLink>
  </div>
  <p v-else role="status" class="mt-4 text-muted">Membuka favorit.</p>
</template>
