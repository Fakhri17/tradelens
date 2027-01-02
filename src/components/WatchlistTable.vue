<script setup lang="ts">
import { RouterLink } from 'vue-router'

import { phaseLabels } from '@/config/flow'
import { flowLimits } from '@/core/flow/moneyFlow'
import type { Stance, StockInsight } from '@/core/flow/verdict'
import { getClosedCandles } from '@/core/market/dataStatus'
import { costLimits } from '@/core/flow/verdict'
import type { MarketData } from '@/schemas/market'
import {
  formatCompact,
  formatCompany,
  formatNumber,
  formatRupiah,
  formatSignedPercent,
} from '@/utils/format'
import { listWarnings, stanceOf } from '@/utils/insight'
import FlowGauge from './FlowGauge.vue'
import MiniCandles from './MiniCandles.vue'
import WatchlistButton from './WatchlistButton.vue'

export interface WatchlistRow {
  code: string
  data: MarketData | null
  insight: StockInsight | null
  note: string | undefined
  problem: string
}

const { rows } = defineProps<{ rows: WatchlistRow[] }>()
const selected = defineModel<string | null>('selected', { required: true })

const stanceColors: Record<Stance, string> = {
  ready: 'border-up text-up',
  wait: 'border-accent text-accent',
  avoid: 'border-down text-down',
}

const TOP_BUYERS = 3

const colorOf = (change: number | null) => {
  if (!change) return 'text-muted'
  return change > 0 ? 'text-up' : 'text-down'
}

function gapColor(gap: number) {
  if (gap > costLimits.bad) return 'text-down'
  return gap > costLimits.caution ? 'text-accent' : 'text-up'
}
</script>

<template>
  <table class="w-full">
    <thead class="text-left text-sm text-muted">
      <tr class="border-b border-line">
        <th scope="col" class="w-16 py-3 pl-4 font-normal max-md:hidden">3 hari</th>
        <th scope="col" class="py-3 pl-4 font-normal">Saham</th>
        <th scope="col" class="w-36 px-3 py-3 font-normal max-md:hidden">Jejak 20 hari</th>
        <th scope="col" class="w-28 px-3 py-3 font-normal max-lg:hidden xl:max-2xl:hidden">
          Harga rata-rata
        </th>
        <th scope="col" class="w-36 px-3 py-3 font-normal max-2xl:hidden">Broker beli bersih</th>
        <th scope="col" class="px-3 py-3 font-normal">Keterangan</th>
        <th scope="col" class="w-12"><span class="sr-only">Favorit</span></th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="{ code, data, insight, note, problem } in rows"
        :key="code"
        class="border-b border-line last:border-b-0"
        :class="{ 'xl:bg-soft/60': code === selected }"
      >
        <td class="py-3 pl-4 max-md:hidden">
          <MiniCandles v-if="data" :candles="getClosedCandles(data)" />
        </td>
        <th scope="row" class="py-3 pl-4 text-left font-normal">
          <span class="flex flex-wrap items-center gap-x-3">
            <RouterLink
              :to="{ name: 'stock', params: { kode: code } }"
              class="inline-flex min-h-11 items-center text-lg link"
            >
              {{ code }}<span class="sr-only">, buka grafik</span>
            </RouterLink>
            <button
              type="button"
              :aria-pressed="code === selected"
              class="min-h-9 rounded-lg border border-muted px-3 text-sm font-semibold hover:border-accent hover:text-accent active:bg-soft aria-pressed:border-accent aria-pressed:text-accent max-xl:hidden"
              @click="selected = code"
            >
              Analisis<span class="sr-only">, {{ code }}</span>
            </button>
          </span>
          <template v-if="data">
            <span class="block max-w-24 truncate sm:max-w-44 text-sm text-muted">{{
              formatCompany(data.name)
            }}</span>
            <span v-if="insight" class="block whitespace-nowrap">
              <strong>{{ formatRupiah(insight.summary.price) }}</strong>
              <span
                v-if="insight.summary.change !== null"
                class="text-sm font-semibold max-sm:block sm:ml-2"
                :class="colorOf(insight.summary.change)"
              >
                {{ formatSignedPercent(insight.summary.change) }}
              </span>
            </span>
          </template>
        </th>
        <td class="px-3 py-3 max-md:hidden">
          <FlowGauge
            v-if="insight?.flow"
            compact
            :strength="insight.flow.strength"
            :strong-at="flowLimits.strong"
            :level="insight.flow.level"
          />
        </td>
        <td class="px-3 py-3 whitespace-nowrap max-lg:hidden xl:max-2xl:hidden">
          <template v-if="insight?.costGap != null">
            {{ formatNumber(Math.round(insight.summary.price / (1 + insight.costGap))) }}
            <span class="block text-sm font-semibold" :class="gapColor(insight.costGap)">
              {{ formatSignedPercent(insight.costGap) }}
            </span>
            <span class="block text-sm text-muted">{{
              insight.brokers ? '3 broker' : 'pasar'
            }}</span>
          </template>
        </td>
        <td class="px-3 py-3 text-sm max-2xl:hidden">
          <ol v-if="insight?.brokers">
            <li
              v-for="buyer in insight.brokers.buyers.slice(0, TOP_BUYERS)"
              :key="buyer.code"
              class="flex justify-between gap-3"
            >
              <strong>{{ buyer.code }}</strong>
              <span class="text-up">{{ formatCompact(buyer.netValue) }}</span>
            </li>
          </ol>
          <span v-else class="text-muted">Belum diambil</span>
        </td>
        <td class="px-3 py-3">
          <ul v-if="insight" class="flex flex-wrap gap-1.5 text-sm sm:whitespace-nowrap">
            <li
              class="rounded border px-2 py-0.5 font-semibold"
              :class="stanceColors[insight.stance]"
            >
              {{ stanceOf(insight) }}
            </li>
            <li v-if="insight.flow" class="rounded bg-soft px-2 py-0.5">
              {{ phaseLabels[insight.flow.phase].name }}
            </li>
            <li
              v-for="warning in listWarnings(insight)"
              :key="warning"
              class="rounded bg-soft px-2 py-0.5 text-down"
            >
              {{ warning }}
            </li>
          </ul>
          <p v-else class="text-sm text-muted">{{ problem }}</p>
          <p v-if="note" class="mt-1.5 text-sm break-words">Catatan: {{ note }}</p>
        </td>
        <td class="pr-2"><WatchlistButton :code="code" compact /></td>
      </tr>
    </tbody>
  </table>
</template>
