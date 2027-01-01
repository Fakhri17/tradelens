<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import { getMinimumCandles, type SwingSignal } from '@/core/strategies/swing'
import type { Settings } from '@/schemas/settings'
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatRatio,
  formatRupiah,
  formatRupiahWords,
  formatSignedPercent,
} from '@/utils/format'

const { code, signal, settings, candleCount } = defineProps<{
  code: string
  signal: SwingSignal
  settings: Settings
  candleCount: number
}>()

const criteria = computed(() => {
  if (!('criteria' in signal)) return []
  const { general, swing } = settings
  const { candle, indicators, previousRsi } = signal
  const fast = `EMA ${swing.emaFast}`
  const slow = `EMA ${swing.emaSlow}`
  return [
    {
      label: `Harga tutup di atas ${slow}`,
      value: `${formatNumber(candle.close)}, ${slow} ${formatNumber(indicators.emaSlow ?? 0)}`,
      passed: signal.criteria.closeAboveEmaSlow,
    },
    {
      label: `${fast} di atas ${slow}`,
      value: `${fast} ${formatNumber(indicators.emaFast ?? 0)}`,
      passed: signal.criteria.emaFastAboveEmaSlow,
    },
    {
      label: `RSI ${swing.rsiPeriod} baru naik melewati ${formatNumber(swing.rsiLevel)}`,
      value: `dari ${formatNumber(previousRsi)} ke ${formatNumber(indicators.rsi ?? 0)}`,
      passed: signal.criteria.rsiCrossover,
    },
    {
      label: `Volume lebih dari ${formatNumber(swing.volumeMultiplier)} kali rata-rata ${swing.volumePeriod} hari`,
      value: `${formatRatio(indicators.relativeVolume ?? 0)} kali`,
      passed: signal.criteria.volumeAboveAverage,
    },
    {
      label: `Nilai transaksi harian minimal Rp ${formatNumber(general.minAverageValueBillion)} miliar`,
      value: `rata-rata ${formatRupiahWords(indicators.averageValue ?? 0)}`,
      passed: signal.criteria.liquidity,
    },
  ]
})
const passedCount = computed(() => criteria.value.filter(({ passed }) => passed).length)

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

      <div class="mt-3 grid gap-x-10 gap-y-6 md:grid-cols-[3fr_2fr]">
        <ul class="border-t border-line">
          <li
            v-for="criterion in criteria"
            :key="criterion.label"
            class="flex items-baseline justify-between gap-4 border-b border-line py-2"
          >
            <span>
              {{ criterion.label }}
              <span class="block text-sm text-muted">{{ criterion.value }}</span>
            </span>
            <span class="font-semibold" :class="criterion.passed ? 'text-up' : 'text-down'">
              {{ criterion.passed ? 'Lolos' : 'Gagal' }}
            </span>
          </li>
        </ul>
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
