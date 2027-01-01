<script setup lang="ts">
import { computed } from 'vue'

import { strategyLabels } from '@/config/strategies'
import { summarizeJournal } from '@/core/journal/journal'
import type { JournalEntry } from '@/schemas/journal'
import { formatNumber, formatPercent, formatSignedRupiah } from '@/utils/format'
import MonthlyResults from './MonthlyResults.vue'

const { entries } = defineProps<{ entries: JournalEntry[] }>()

const stats = computed(() => summarizeJournal(entries))
const rows = computed(() => [
  { name: 'Semua', summary: stats.value.total },
  ...stats.value.strategies
    .filter(({ summary }) => summary.trades)
    .map(({ strategy, summary }) => ({ name: strategyLabels[strategy].name, summary })),
])

const show = (value: number | null, format: (value: number) => string) =>
  value === null ? 'Tidak ada' : format(value)
</script>

<template>
  <section aria-labelledby="journal-stats-title">
    <h2 id="journal-stats-title" class="text-lg font-bold">Hasil trade Anda</h2>
    <p v-if="!stats.total.trades" class="mt-1">
      Belum ada trade yang sudah dijual, jadi hasilnya belum bisa dihitung.
      {{ stats.openCount }} trade masih dipegang.
    </p>
    <template v-else>
      <p class="mt-1 text-5xl font-bold tracking-tight">
        {{ formatSignedRupiah(stats.total.netProfit) }}
      </p>
      <p class="mt-2">
        Laba bersih setelah fee dari {{ stats.total.trades }} trade yang sudah dijual.
        {{ stats.openCount }} trade masih dipegang dan tidak dihitung.
      </p>

      <div class="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-[3fr_2fr]">
        <section class="min-w-0" aria-labelledby="journal-strategy-title">
          <h3 id="journal-strategy-title" class="font-bold">Hasil per strategi</h3>
          <div
            class="mt-2 overflow-x-auto"
            tabindex="0"
            role="region"
            aria-label="Tabel hasil per strategi"
          >
            <table class="w-full text-right">
              <thead class="text-sm text-muted">
                <tr class="border-b border-line align-bottom">
                  <th scope="col" class="py-2 text-left font-normal">Strategi</th>
                  <th scope="col" class="py-2 pl-4 font-normal">Trade</th>
                  <th scope="col" class="py-2 pl-4 font-normal">Win rate</th>
                  <th scope="col" class="py-2 pl-4 font-normal">Laba bersih</th>
                  <th scope="col" class="py-2 pl-4 font-normal">Rata-rata per trade</th>
                  <th scope="col" class="py-2 pl-4 font-normal">Profit factor</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="{ name, summary } in rows" :key="name" class="border-b border-line">
                  <th scope="row" class="py-2 text-left font-normal">{{ name }}</th>
                  <td class="pl-4">{{ summary.trades }}</td>
                  <td class="pl-4">{{ show(summary.winRate, formatPercent) }}</td>
                  <td class="pl-4 font-semibold whitespace-nowrap">
                    {{ formatSignedRupiah(summary.netProfit) }}
                  </td>
                  <td class="pl-4 whitespace-nowrap">
                    {{ show(summary.expectancy, formatSignedRupiah) }}
                  </td>
                  <td class="pl-4 whitespace-nowrap">
                    {{ show(summary.profitFactor, formatNumber) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="mt-2 text-sm text-muted">
            Profit factor adalah total untung dibagi total rugi. Di bawah 1 berarti rugi.
          </p>
        </section>
        <MonthlyResults :months="stats.months" />
      </div>
    </template>
  </section>
</template>
