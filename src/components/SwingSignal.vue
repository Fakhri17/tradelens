<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import { getMinimumCandles, type SwingSignal } from '@/core/strategies/swing'
import type { Settings } from '@/schemas/settings'
import { formatDate, formatPercent, formatRupiah, formatSignedPercent } from '@/utils/format'
import SwingCriteria from './SwingCriteria.vue'
import TradingPlan from './TradingPlan.vue'

const { code, signal, settings, candleCount, now } = defineProps<{
  code: string
  signal: SwingSignal
  settings: Settings
  candleCount: number
  now: number
}>()

const criteria = computed(() => ('criteria' in signal ? Object.values(signal.criteria) : []))
const passedCount = computed(() => criteria.value.filter(Boolean).length)

const otherIndicators = computed(() => {
  if (!('criteria' in signal)) return []
  const { atr, openingGap, rangePosition } = signal.indicators
  return [
    {
      label: `ATR ${settings.swing.atrPeriod}`,
      value: atr === null ? 'Tidak ada' : formatRupiah(atr),
      hint: 'Rata-rata lebar gerak harga dalam sehari.',
    },
    {
      label: 'Gap pembukaan',
      value: openingGap === null ? 'Tidak ada' : formatSignedPercent(openingGap),
      hint: 'Selisih harga buka dengan penutupan hari sebelumnya.',
    },
    {
      label: 'Posisi penutupan',
      value: rangePosition === null ? 'Tidak ada' : formatPercent(rangePosition),
      hint: '0% berarti tutup di harga terendah hari itu, 100% di harga tertinggi.',
    },
  ]
})
</script>

<template>
  <section aria-labelledby="signal-title">
    <h2 id="signal-title" class="text-lg font-bold">Sinyal Swing</h2>

    <p v-if="signal.status === 'stale'" class="mt-1">
      Data basi, jadi sinyal tidak dihitung. Muat ulang data dulu.
    </p>
    <p v-else-if="signal.status === 'insufficient'" class="mt-1">
      Data tidak mencukupi. Butuh minimal {{ getMinimumCandles(settings.swing) }} hari bursa yang
      ada transaksinya, baru tersedia {{ candleCount }}.
    </p>

    <template v-if="'criteria' in signal">
      <p class="mt-1">
        <strong>
          {{ signal.status === 'met' ? 'Memenuhi kriteria' : 'Tidak memenuhi kriteria' }}</strong>,
        {{ passedCount }} dari {{ criteria.length }} syarat lolos pada penutupan
        {{ formatDate(signal.candle.date) }}.
      </p>

      <TradingPlan
        v-if="signal.status === 'met'"
        class="mt-4"
        :signal="signal"
        :settings="settings"
        :now="now"
      />

      <div class="mt-3 grid gap-x-10 gap-y-6 md:grid-cols-[3fr_2fr]">
        <SwingCriteria :signal="signal" :settings="settings" />
        <dl class="border-t border-line">
          <div
            v-for="indicator in otherIndicators"
            :key="indicator.label"
            class="flex items-baseline justify-between gap-4 border-b border-line py-2"
          >
            <dt>
              {{ indicator.label }}
              <span class="block text-sm text-muted">{{ indicator.hint }}</span>
            </dt>
            <dd class="text-right font-semibold whitespace-nowrap">{{ indicator.value }}</dd>
          </div>
        </dl>
      </div>
    </template>

    <p class="mt-3 text-sm text-muted">
      Memenuhi kriteria bukan berarti akan untung. Lihat hasil ujinya di
      <RouterLink
        :to="{ name: 'backtest', query: { kode: code } }"
        class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
        >Backtest</RouterLink
      >
      atau ubah kriterianya di
      <RouterLink
        :to="{ name: 'settings' }"
        class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
        >Pengaturan</RouterLink
      >.
    </p>
  </section>
</template>
