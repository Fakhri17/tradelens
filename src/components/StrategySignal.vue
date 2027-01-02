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
  met: 'Cocok',
  watch: 'Hampir cocok',
  unmet: 'Belum cocok',
}

const criteria = computed(() => ('criteria' in signal ? Object.values(signal.criteria) : []))
const passedCount = computed(() => criteria.value.filter(Boolean).length)

const otherIndicators = computed(() => {
  if (!('criteria' in signal)) return []
  const { atr, openingGap, rangePosition } = signal.indicators
  const rows = [
    {
      label: 'Gerak harian',
      value: atr === null ? 'Tidak ada' : formatRupiah(atr),
      hint: `Biasanya harga naik turun selebar ini dalam sehari (ATR ${settings.swing.atrPeriod}).`,
    },
    {
      label: 'Lompatan waktu dibuka',
      value: openingGap === null ? 'Tidak ada' : formatSignedPercent(openingGap),
      hint: 'Selisih harga buka dengan penutupan hari sebelumnya (gap).',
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
  <section class="panel" aria-labelledby="signal-title">
    <h2 id="signal-title" class="mb-3 text-xl font-bold">Sudah waktunya beli {{ code }}?</h2>
    <StrategyPicker v-model="strategy" />

    <p v-if="signal.status === 'stale'" class="mt-4">
      Harganya masih yang lama, jadi belum bisa dijawab. Coba perbarui harganya. Kalau tetap sama,
      mungkin sahamnya lagi berhenti diperdagangkan.
    </p>
    <p v-else-if="signal.status === 'insufficient'" class="mt-4">
      Riwayatnya kurang. Butuh minimal {{ getMinimumCandles(strategy, settings) }} hari bursa yang
      ada transaksinya, baru ada {{ candleCount }}.
    </p>
    <BsjpSchedule v-else-if="signal.status === 'closed'" class="mt-4" :settings :now />
    <p v-else-if="signal.status === 'delayed'" class="mt-4 max-w-prose">
      Harganya terlambat lebih dari {{ settings.general.maxDelayMinutes }} menit, jadi sinyal BSJP
      belum bisa dihitung. Coba perbarui harganya sebentar lagi.
    </p>

    <template v-if="'criteria' in signal">
      <p class="mt-4">
        <strong class="block text-2xl font-extrabold tracking-tight">
          {{ statusLabels[signal.status] }} buat {{ strategyLabels[strategy].name }}
        </strong>
        {{ passedCount }} dari {{ criteria.length }} syarat terpenuhi, dihitung dari
        <template v-if="signal.strategy === 'bsjp'">
          <strong>harga sementara</strong> {{ formatDateTime(signal.marketTime) }}.
        </template>
        <template v-else>harga penutupan {{ formatDate(signal.candle.date) }}.</template>
      </p>

      <TradingPlan
        v-if="signal.status === 'met'"
        class="mt-4"
        :signal="signal"
        :settings="settings"
        :now="now"
      />

      <StrategyCriteria class="mt-3" :signal="signal" :settings="settings" />

      <details class="mt-2">
        <summary class="py-2.5 font-semibold text-accent hover:underline">
          Angka pendukung dan arti istilah
        </summary>
        <dl class="max-w-2xl">
          <div
            v-for="indicator in otherIndicators"
            :key="indicator.label"
            class="flex items-baseline justify-between gap-4 border-b border-line py-2.5"
          >
            <dt>
              {{ indicator.label }}
              <span class="block text-sm text-muted">{{ indicator.hint }}</span>
            </dt>
            <dd class="text-right font-semibold whitespace-nowrap">{{ indicator.value }}</dd>
          </div>
        </dl>
        <TermTips class="mt-2" :names="['ema', 'rsi', 'atr', 'ara', 'ihsg']" />
      </details>
    </template>

    <p class="mt-3 max-w-prose text-sm text-muted">
      Cocok bukan berarti pasti untung. Lihat dulu
      <RouterLink :to="{ name: 'backtest', query: { kode: code, strategi: strategy } }" class="link"
        >hasil ujinya di {{ code }}</RouterLink
      >, atau ubah syaratnya di
      <RouterLink :to="{ name: 'settings' }" class="link">Pengaturan</RouterLink>.
    </p>
  </section>
</template>
