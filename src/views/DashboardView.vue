<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import JournalSummary from '@/components/JournalSummary.vue'
import SparkLine from '@/components/SparkLine.vue'
import StockList from '@/components/StockList.vue'
import TermTips from '@/components/TermTips.vue'
import { useNow } from '@/composables/useNow'
import { useStockCodes } from '@/composables/useStockCodes'
import { isCalendarVerified } from '@/config/exchange'
import { allStocks, lq45 } from '@/config/stocks'
import { strategyLabels } from '@/config/strategies'
import { getMarketSession } from '@/core/market/calendar'
import type { MarketCondition } from '@/core/market/condition'
import { getLastSettledDate } from '@/core/market/dataStatus'
import { summarizeStock } from '@/core/screener/stockList'
import { useMarketStore } from '@/stores/market'
import { useScreenerStore } from '@/stores/screener'
import { useSettingsStore } from '@/stores/settings'
import { formatDate, formatMoment, formatNumber, formatSignedPercent } from '@/utils/format'

const MAX_SIGNALS = 3

const sessionLabels = {
  open: 'Bursa lagi buka sampai',
  break: 'Bursa lagi istirahat siang, buka lagi',
  closed: 'Bursa lagi tutup, buka lagi',
}

const conditionTexts: Record<MarketCondition, string> = {
  bullish: 'Sebulan ini pasar lagi naik.',
  sideways: 'Sebulan ini pasar belum jelas arahnya.',
  bearish: 'Sebulan ini pasar lagi turun, lebih hati-hati.',
  unknown: 'Arah pasar belum bisa dibaca, datanya belum lengkap.',
}

const store = useScreenerStore()
const { index, indexError, conditions } = storeToRefs(useMarketStore())
const { settings } = storeToRefs(useSettingsStore())
const { allCodes } = useStockCodes()
const now = useNow()

const session = computed(() => {
  const { status, changesAt } = getMarketSession(now.value)
  return `${sessionLabels[status]} ${formatMoment(changesAt, now.value)}`
})

const ihsg = computed(
  () => index.value && summarizeStock(index.value, settings.value.swing, now.value),
)
const condition = computed(
  () => conditions.value.get(getLastSettledDate(now.value))?.condition ?? 'unknown',
)

const isScanned = computed(() => allCodes.value !== null && store.hasScanned(allCodes.value))
const hasPrices = computed(() => allCodes.value?.some((code) => store.stocks.get(code)))
const signals = computed(() =>
  isScanned.value ? store.getSignals(allCodes.value!, now.value) : [],
)
const heroLink = 'font-semibold underline underline-offset-4 active:no-underline'
</script>

<template>
  <section
    class="grid gap-x-10 gap-y-3 hero md:grid-cols-[3fr_2fr]"
    aria-label="Kondisi pasar dan sinyal beli"
  >
    <div>
      <p class="text-sm text-on-hero-muted sm:text-base">{{ session }}.</p>
      <div v-if="ihsg" class="mt-2 flex items-center justify-between gap-5 md:justify-start">
        <p>
          <span class="block text-sm text-on-hero-muted">IHSG {{ formatDate(ihsg.date) }}</span>
          <span class="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {{ formatNumber(ihsg.price) }}
          </span>
          <span v-if="ihsg.change !== null" class="ml-2 font-semibold whitespace-nowrap">
            {{ formatSignedPercent(ihsg.change) }}
          </span>
        </p>
        <SparkLine :values="ihsg.monthCloses" class="w-24 shrink-0 sm:w-36" />
      </div>
      <p v-if="ihsg" class="mt-1">{{ conditionTexts[condition] }}</p>
      <p v-else-if="indexError" class="mt-3">IHSG belum bisa diambil. {{ indexError }}</p>
      <p v-else role="status" class="mt-3">Mengambil angka IHSG.</p>
    </div>

    <div
      class="border-t border-on-hero/25 pt-2 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-4 md:border-t-0 md:border-l md:pt-0 md:pl-8"
    >
      <h2 class="font-bold">Sinyal beli</h2>
      <p v-if="!isScanned">Lagi dicek satu per satu.</p>
      <template v-else-if="signals.length">
        <RouterLink
          v-for="{ code, strategy } in signals.slice(0, MAX_SIGNALS)"
          :key="`${code}-${strategy}`"
          :to="{ name: 'stock', params: { kode: code }, query: { strategi: strategy } }"
          class="flex min-h-11 items-center gap-2"
        >
          <span :class="heroLink">{{ code }}</span>
          <span>
            {{ strategyLabels[strategy].name
            }}<span class="max-md:hidden">, {{ strategyLabels[strategy].hint }}</span>
          </span>
        </RouterLink>
      </template>
      <p v-else class="md:mt-1">
        {{
          hasPrices
            ? 'Belum ada yang memenuhi semua syarat.'
            : 'Belum bisa dicek, karena harganya gagal diambil.'
        }}
      </p>
      <RouterLink
        v-if="isScanned"
        :to="{ name: 'screener' }"
        class="inline-flex min-h-11 items-center"
        :class="heroLink"
      >
        {{ signals.length > MAX_SIGNALS ? `Lihat semua, ${signals.length}` : 'Lihat rinciannya' }}
      </RouterLink>
    </div>
  </section>

  <JournalSummary class="mt-5" />

  <h1 class="mt-5 mb-2 text-2xl sm:mt-7 sm:mb-3 font-extrabold tracking-tight sm:text-3xl">
    Mau cari saham yang gimana?
  </h1>
  <StockList v-if="allCodes" :scanned-codes="allCodes" page="home" />

  <div class="mt-6 max-w-prose text-sm text-muted">
    <p>
      Isi daftarnya {{ allStocks.codes.length }} saham di Bursa Efek Indonesia, diperbarui
      {{ formatDate(allStocks.updatedAt) }}, ditambah favoritmu. Saham yang baru IPO setelah itu
      bisa dibuka dengan mengetik kodenya. Daftar LQ45 berlaku sampai
      {{ formatDate(lq45.effectiveTo) }}.
    </p>
    <p class="mt-2">
      Kode dan bidang usahanya dari
      <a
        href="https://id.wikipedia.org/wiki/Daftar_perusahaan_yang_tercatat_di_Bursa_Efek_Indonesia"
        class="link"
        >Wikipedia</a
      >
      (CC BY-SA 4.0) dan berita IPO.
      <template v-if="!allStocks.verified || !isCalendarVerified">
        Daftar ini, jam bursa, dan hari liburnya belum diverifikasi ke idx.co.id.
      </template>
    </p>
  </div>
  <TermTips class="mt-2" :names="['ihsg', 'lq45', 'lot', 'volume', 'rsi']" />
</template>
