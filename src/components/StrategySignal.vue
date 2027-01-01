<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import { strategyLabels } from '@/config/strategies'
import { getMinimumCandles, type Signal } from '@/core/strategies/strategies'
import type { Settings } from '@/schemas/settings'
import type { StrategyName } from '@/schemas/strategy'
import {
  formatDate,
  formatDateTime,
  formatPercent,
  formatRupiah,
  formatSignedPercent,
} from '@/utils/format'
import BsjpSchedule from './BsjpSchedule.vue'
import StrategyCriteria from './StrategyCriteria.vue'
import StrategyPicker from './StrategyPicker.vue'
import TermTips from './TermTips.vue'
import TradingPlan from './TradingPlan.vue'

const { code, signal, settings, candleCount, now } = defineProps<{
  code: string
  signal: Signal
  settings: Settings
  candleCount: number
  now: number
}>()

const strategy = defineModel<StrategyName>('strategy', { required: true })

const statusLabels = {
  met: 'Memenuhi kriteria',
  watch: 'Layak dipantau',
  unmet: 'Tidak memenuhi kriteria',
}

const criteria = computed(() => ('criteria' in signal ? Object.values(signal.criteria) : []))
const passedCount = computed(() => criteria.value.filter(Boolean).length)

const otherIndicators = computed(() => {
  if (!('criteria' in signal)) return []
  const { atr, openingGap, rangePosition } = signal.indicators
  const rows = [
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
  return 'closeNearHigh' in signal.criteria ? rows.slice(0, -1) : rows
})
</script>

<template>
  <section aria-labelledby="signal-title">
    <h2 id="signal-title" class="text-lg font-bold">Sinyal {{ strategyLabels[strategy].name }}</h2>
    <StrategyPicker v-model="strategy" class="mt-1" />

    <p v-if="signal.status === 'stale'" class="mt-1">
      Data basi, jadi sinyal tidak dihitung. Muat ulang data dulu.
    </p>
    <p v-else-if="signal.status === 'insufficient'" class="mt-1">
      Data tidak mencukupi. Butuh minimal {{ getMinimumCandles(strategy, settings) }} hari bursa
      yang ada transaksinya, baru tersedia {{ candleCount }}.
    </p>
    <BsjpSchedule v-else-if="signal.status === 'closed'" class="mt-1" :settings :now />
    <p v-else-if="signal.status === 'delayed'" class="mt-1 max-w-prose">
      Data terlambat lebih dari {{ settings.general.maxDelayMinutes }} menit, jadi sinyal BSJP tidak
      dihitung. Muat ulang data, atau tunggu sumbernya memperbarui harga.
    </p>

    <template v-if="'criteria' in signal">
      <p class="mt-1">
        <strong> {{ statusLabels[signal.status] }}</strong>, {{ passedCount }} dari
        {{ criteria.length }} syarat lolos pada
        <template v-if="signal.strategy === 'bsjp'">
          <strong>DATA SEMENTARA</strong> {{ formatDateTime(signal.marketTime) }}.
        </template>
        <template v-else>penutupan {{ formatDate(signal.candle.date) }}.</template>
      </p>

      <TradingPlan
        v-if="signal.status === 'met'"
        class="mt-4"
        :signal="signal"
        :settings="settings"
        :now="now"
      />

      <div class="mt-3 grid gap-x-10 gap-y-6 md:grid-cols-[3fr_2fr]">
        <StrategyCriteria :signal="signal" :settings="settings" />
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
      <TermTips class="mt-2" :names="['ema', 'rsi', 'atr', 'ara', 'ihsg']" />
    </template>

    <p class="mt-3 text-sm text-muted">
      Memenuhi kriteria bukan berarti akan untung. Lihat hasil ujinya di
      <RouterLink
        :to="{ name: 'backtest', query: { kode: code, strategi: strategy } }"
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
