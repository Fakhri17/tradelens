<script setup lang="ts">
import { computed, ref } from 'vue'

import EquityChart from '@/components/EquityChart.vue'
import MonthlyResults from '@/components/MonthlyResults.vue'
import ShowMore from '@/components/ShowMore.vue'
import { theme } from '@/composables/useTheme'
import { SHARES_PER_LOT } from '@/config/exchange'
import { strategyLabels } from '@/config/strategies'
import type { PeriodResult } from '@/core/backtest/runBacktest'
import type { ExitReason, SkipReason } from '@/core/backtest/backtestStock'
import { groupByMonth, groupByReturn } from '@/core/metrics/metrics'
import type { StrategyName } from '@/schemas/strategy'
import { formatDate, formatNumber, formatSignedPercent, formatSignedRupiah } from '@/utils/format'

const { strategy, result } = defineProps<{ strategy: StrategyName; result: PeriodResult }>()

const exitLabels: Record<ExitReason, string> = {
  stop: 'Kena batas rugi',
  target: 'Kena target jual',
  time: 'Waktunya habis',
  open: 'Belum selesai',
}
const skipLabels: Record<SkipReason, string> = {
  noCandle: 'periode ini berakhir sebelum hari belinya',
  suspended: 'besoknya saham ini tidak diperdagangkan',
  upperLimit: 'harganya mentok di batas atas (ARA), jadi dianggap tidak kebagian',
  gapUp: 'dibuka naik terlalu tinggi, jadi belinya dibatalkan',
  tooExpensive: 'modal per saham tidak cukup untuk 1 lot',
}

const months = computed(() => groupByMonth(result.trades))
const returnGroups = computed(() => groupByReturn(result.trades))
const largestGroup = computed(() => Math.max(...returnGroups.value.map(({ count }) => count)))
const history = computed(() => [...result.trades, ...result.openTrades].reverse())

const shownTrades = ref(50)
const shownSkips = ref(50)

const colorOf = (profit: number) => (profit > 0 ? 'text-up' : profit < 0 ? 'text-down' : '')

function formatRange(from: number | null, to: number | null) {
  if (from === null) return `Di bawah ${formatNumber(to! * 100)}%`
  if (to === null) return `${formatNumber(from * 100)}% ke atas`
  return `${formatNumber(from * 100)}% sampai ${formatNumber(to * 100)}%`
}
</script>

<template>
  <div>
    <template v-if="result.trades.length">
      <h3 class="mb-3 font-bold">Naik turunnya modal</h3>
      <EquityChart
        :key="theme"
        :name="strategyLabels[strategy].name"
        :equity="result.equity"
        :buy-and-hold="result.buyAndHold.equity"
      />

      <div class="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2">
        <MonthlyResults :months="months" />

        <section aria-labelledby="distribution-title">
          <h3 id="distribution-title" class="font-bold">Untung dan rugi tiap transaksi</h3>
          <table class="mt-2 w-full">
            <thead class="text-sm text-muted">
              <tr class="border-b border-line">
                <th scope="col" class="py-2 text-left font-normal">Hasil bersih</th>
                <th scope="col" colspan="2" class="py-2 text-right font-normal">
                  Jumlah transaksi
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="{ from, to, count } in returnGroups"
                :key="`${from}`"
                class="border-b border-line"
              >
                <th scope="row" class="py-2 text-left font-normal whitespace-nowrap">
                  {{ formatRange(from, to) }}
                </th>
                <td class="w-full px-4" aria-hidden="true">
                  <div
                    class="h-3 rounded-r-sm"
                    :class="from !== null && from >= 0 ? 'bg-up' : 'bg-down'"
                    :style="{ width: `${(count / largestGroup) * 100}%` }"
                  ></div>
                </td>
                <td class="text-right font-semibold">{{ count }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </template>
    <p v-else>
      Tidak ada transaksi yang selesai di periode ini, jadi belum ada yang bisa digambar. Coba uji
      semua LQ45 supaya sinyalnya lebih banyak.
    </p>

    <details v-if="history.length" class="mt-8 border-y border-line">
      <summary class="py-3 font-semibold text-accent hover:underline active:text-accent-strong">
        Lihat {{ history.length }} transaksinya
      </summary>
      <div class="overflow-x-auto pb-4" tabindex="0" role="region" aria-label="Daftar transaksi">
        <table class="w-full min-w-4xl text-right">
          <thead class="text-sm text-muted">
            <tr class="border-b border-line">
              <th scope="col" class="py-2 text-left font-normal">Saham</th>
              <th scope="col" class="py-2 font-normal">Tanggal beli</th>
              <th scope="col" class="py-2 font-normal">Harga beli</th>
              <th scope="col" class="py-2 font-normal">Batas rugi</th>
              <th scope="col" class="py-2 font-normal">Target jual</th>
              <th scope="col" class="py-2 font-normal">Tanggal jual</th>
              <th scope="col" class="py-2 font-normal">Harga jual</th>
              <th scope="col" class="py-2 font-normal">Lot</th>
              <th scope="col" class="py-2 font-normal">Alasan jual</th>
              <th scope="col" class="py-2 font-normal">Hasil bersih</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="trade in history.slice(0, shownTrades)"
              :key="`${trade.code}-${trade.entryDate}`"
              class="border-b border-line"
            >
              <th scope="row" class="py-2 text-left">{{ trade.code }}</th>
              <td>{{ formatDate(trade.entryDate) }}</td>
              <td>{{ formatNumber(trade.entryPrice) }}</td>
              <td>{{ trade.stop === null ? 'Tidak ada' : formatNumber(trade.stop) }}</td>
              <td>{{ trade.target === null ? 'Tidak ada' : formatNumber(trade.target) }}</td>
              <td>{{ trade.exitReason === 'open' ? 'Belum' : formatDate(trade.exitDate) }}</td>
              <td>{{ trade.exitReason === 'open' ? 'Belum' : formatNumber(trade.exitPrice) }}</td>
              <td>{{ formatNumber(trade.shares / SHARES_PER_LOT) }}</td>
              <td>{{ exitLabels[trade.exitReason] }}</td>
              <td v-if="trade.exitReason === 'open'">Tidak dihitung</td>
              <td v-else class="font-semibold" :class="colorOf(trade.netProfit)">
                {{ formatSignedRupiah(trade.netProfit) }} ({{
                  formatSignedPercent(trade.netReturn)
                }})
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ShowMore v-model="shownTrades" :total="history.length" />
    </details>

    <p v-if="result.openTrades.length" class="mt-4">
      {{ result.openTrades.length }} transaksi belum selesai saat periodenya berakhir, jadi tidak
      dihitung di mana pun: {{ result.openTrades.map(({ code }) => code).join(', ') }}.
    </p>
    <details v-if="result.skipped.length" class="mt-4 border-y border-line">
      <summary class="py-3 font-semibold text-accent hover:underline active:text-accent-strong">
        Lihat {{ result.skipped.length }} sinyal yang tidak dibeli
      </summary>
      <ul class="list-disc pb-4 pl-5">
        <li
          v-for="signal in result.skipped.slice(0, shownSkips)"
          :key="`${signal.code}-${signal.signalDate}`"
        >
          {{ signal.code }}, {{ formatDate(signal.signalDate) }}: {{ skipLabels[signal.reason] }}.
        </li>
      </ul>
      <ShowMore v-model="shownSkips" :total="result.skipped.length" />
    </details>
  </div>
</template>
