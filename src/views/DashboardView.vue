<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import BsjpSchedule from '@/components/BsjpSchedule.vue'
import JournalSummary from '@/components/JournalSummary.vue'
import MarketSummary from '@/components/MarketSummary.vue'
import PriceStatus from '@/components/PriceStatus.vue'
import ScanControls from '@/components/ScanControls.vue'
import TermTips from '@/components/TermTips.vue'
import { useNow } from '@/composables/useNow'
import { isCalendarVerified } from '@/config/exchange'
import { lq45 } from '@/config/stocks'
import { strategyLabels } from '@/config/strategies'
import { getMarketSession, toJakartaDate } from '@/core/market/calendar'
import { getLastSettledDate } from '@/core/market/dataStatus'
import { sortRows } from '@/core/screener/screener'
import { getBsjpWindow } from '@/core/strategies/strategies'
import { strategyNameSchema } from '@/schemas/strategy'
import { useMarketStore } from '@/stores/market'
import { useScreenerStore } from '@/stores/screener'
import { useSettingsStore } from '@/stores/settings'
import { formatDate, formatDateTime, formatNumber } from '@/utils/format'

const MAX_SHOWN = 5

const sessionLabels = {
  open: { title: 'Bursa buka', change: 'sampai' },
  break: { title: 'Bursa istirahat siang', change: 'buka lagi' },
  closed: { title: 'Bursa tutup', change: 'buka lagi' },
}

const store = useScreenerStore()
const { index, indexError } = storeToRefs(useMarketStore())
const { settings } = storeToRefs(useSettingsStore())
const now = useNow()

const session = computed(() => {
  const { status, changesAt } = getMarketSession(now.value)
  const { title, change } = sessionLabels[status]
  return { title, detail: `${change} ${formatDateTime(new Date(changesAt).toISOString())}` }
})

const settledDate = computed(() => getLastSettledDate(now.value))
const isScanned = computed(() => store.hasScanned(lq45.codes))
const results = computed(() => {
  if (!isScanned.value) return []
  return strategyNameSchema.options.map((strategy) => {
    const rows = store.getRows(strategy, lq45.codes, now.value)
    return {
      strategy,
      isClosed: strategy === 'bsjp' && now.value < getBsjpWindow(settings.value, now.value).start,
      evaluatedCount: rows.filter(({ signal }) => signal).length,
      candidates: sortRows(
        rows.filter(({ status }) => status === 'met'),
        'score',
      ),
    }
  })
})
const evaluatedCount = computed(() =>
  Math.max(0, ...results.value.map(({ evaluatedCount }) => evaluatedCount)),
)
const candidateCount = computed(() => {
  const codes = results.value.flatMap(({ candidates }) => candidates.map(({ code }) => code))
  return new Set(codes).size
})

const linkClass = 'font-semibold text-accent underline hover:text-accent-strong active:no-underline'
</script>

<template>
  <h1 class="text-2xl font-bold">Dashboard</h1>
  <p class="mt-2">
    <strong>{{ session.title }}</strong>, {{ session.detail }}.
    <span v-if="!isCalendarVerified" class="block text-sm text-muted">
      Jam dan hari libur bursa BELUM DIVERIFIKASI ke idx.co.id.
    </span>
  </p>

  <section class="mt-8" aria-labelledby="candidates-title">
    <h2 id="candidates-title" class="text-5xl font-bold tracking-tight">
      <template v-if="!isScanned">Kandidat</template>
      <template v-else-if="candidateCount">{{ candidateCount }} kandidat</template>
      <template v-else-if="evaluatedCount">NO TRADE</template>
      <template v-else>Belum ada hasil</template>
    </h2>
    <p class="mt-2 max-w-prose">
      <template v-if="!isScanned">
        Memeriksa {{ lq45.codes.length }} saham LQ45 dengan tiga strategi.
      </template>
      <template v-else-if="candidateCount">
        Saham LQ45 yang memenuhi semua syarat minimal satu strategi. Ini bukan jaminan untung, lihat
        dulu hasil ujinya di
        <RouterLink :to="{ name: 'backtest' }" :class="linkClass">Backtest</RouterLink>.
      </template>
      <template v-else-if="evaluatedCount">
        Tidak ada saham LQ45 yang memenuhi semua syarat salah satu strategi saat ini.
      </template>
      <template v-else>
        Tidak ada saham yang datanya cukup dan terbaru, jadi belum bisa disimpulkan.
      </template>
    </p>

    <ul v-if="isScanned" class="mt-4 border-t border-line">
      <li
        v-for="result in results"
        :key="result.strategy"
        class="grid gap-x-8 gap-y-1 border-b border-line py-3 sm:grid-cols-[14rem_minmax(0,1fr)]"
      >
        <div>
          <h3>
            <RouterLink
              :to="{ name: 'screener', query: { strategi: result.strategy } }"
              class="inline-flex min-h-11 items-center text-lg"
              :class="linkClass"
            >
              {{ strategyLabels[result.strategy].name
              }}<span class="sr-only">, buka di Screener</span>
            </RouterLink>
          </h3>
          <p class="text-sm text-muted">{{ strategyLabels[result.strategy].hint }}</p>
          <p v-if="result.strategy !== 'bsjp'" class="text-sm text-muted">
            penutupan {{ formatDate(settledDate) }}
          </p>
          <p v-else-if="!result.isClosed" class="text-sm text-muted">
            <strong class="text-ink">DATA SEMENTARA</strong> {{ formatDate(toJakartaDate(now)) }}
          </p>
        </div>
        <BsjpSchedule v-if="result.isClosed" class="py-2" :settings :now />
        <p v-else-if="!result.evaluatedCount" class="py-2">
          Belum bisa dihitung, datanya kurang atau belum terbaru.
        </p>
        <p v-else-if="!result.candidates.length" class="py-2">
          Tidak ada kandidat dari {{ result.evaluatedCount }} saham yang bisa dihitung.
        </p>
        <ul v-else class="flex flex-wrap gap-x-8">
          <li
            v-for="{ code, score } in result.candidates.slice(0, MAX_SHOWN)"
            :key="code"
            class="flex min-h-11 items-center gap-2"
          >
            <RouterLink
              :to="{ name: 'stock', params: { kode: code }, query: { strategi: result.strategy } }"
              class="inline-flex min-h-11 items-center text-lg"
              :class="linkClass"
              >{{ code }}</RouterLink
            >
            <span class="text-sm text-muted">skor {{ score }}</span>
          </li>
          <li v-if="result.candidates.length > MAX_SHOWN" class="flex min-h-11 items-center">
            <RouterLink
              :to="{ name: 'screener', query: { strategi: result.strategy } }"
              class="inline-flex min-h-11 items-center"
              :class="linkClass"
            >
              {{ result.candidates.length - MAX_SHOWN }} lagi di Screener
            </RouterLink>
          </li>
        </ul>
      </li>
    </ul>

    <ScanControls class="mt-4" :codes="lq45.codes" />
    <TermTips :names="['lq45', 'ihsg', 'ema']" />
  </section>

  <div class="mt-8 grid gap-x-10 gap-y-10 md:grid-cols-[3fr_2fr]">
    <MarketSummary
      v-if="index || indexError"
      :date="settledDate"
      :is-filter-active="settings.general.rejectBearishMarket"
    >
      <div v-if="index" class="mt-1 mb-3">
        <p class="text-3xl font-bold tracking-tight">
          {{ formatNumber(index.candles.at(-1)?.close ?? 0) }}
        </p>
        <PriceStatus
          class="mt-1"
          :data="index"
          :now="now"
          :max-delay-minutes="settings.general.maxDelayMinutes"
        />
      </div>
    </MarketSummary>
    <p v-else role="status" class="text-muted">Mengambil data IHSG.</p>
    <JournalSummary />
  </div>
</template>
