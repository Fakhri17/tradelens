<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import { strategyLabels } from '@/config/strategies'
import { summarizeJournal } from '@/core/journal/journal'
import { useJournalStore } from '@/stores/journal'
import { formatDate, formatNumber, formatPercent, formatSignedRupiah } from '@/utils/format'

const MAX_SHOWN = 5

const store = useJournalStore()
const { entries, error } = storeToRefs(store)

const total = computed(() => summarizeJournal(entries.value ?? []).total)
const openEntries = computed(() => (entries.value ?? []).filter(({ exit }) => !exit))

store.load()
</script>

<template>
  <section aria-labelledby="journal-summary-title">
    <h2 id="journal-summary-title" class="text-lg font-bold">Trade Anda</h2>
    <p v-if="error" role="alert" class="mt-1 font-semibold text-down">{{ error }}</p>
    <p v-else-if="!entries" role="status" class="mt-1 text-muted">Membuka jurnal.</p>
    <p v-else-if="!entries.length" class="mt-1">
      Belum ada trade yang dicatat, jadi belum ada hasil yang bisa diringkas.
    </p>
    <template v-else>
      <p v-if="total.trades === 0" class="mt-1">Belum ada trade yang sudah dijual.</p>
      <template v-else>
        <p class="mt-1 text-3xl font-bold tracking-tight">
          {{ formatSignedRupiah(total.netProfit) }}
        </p>
        <p class="mt-1">
          Laba bersih dari {{ total.trades }} trade yang sudah dijual, win rate
          {{ formatPercent(total.winRate ?? 0) }}.
        </p>
      </template>

      <h3 class="mt-4 font-bold">Masih dipegang, {{ openEntries.length }} trade</h3>
      <ul v-if="openEntries.length" class="mt-1 border-t border-line">
        <li
          v-for="entry in openEntries.slice(0, MAX_SHOWN)"
          :key="entry.id"
          class="flex items-baseline justify-between gap-4 border-b border-line py-2"
        >
          <span>
            <strong>{{ entry.code }}</strong>, {{ strategyLabels[entry.strategy].name }},
            {{ formatNumber(entry.lots) }} lot
          </span>
          <span class="text-right text-sm text-muted"
            >sejak {{ formatDate(`${entry.entryAt}+07:00`) }}</span
          >
        </li>
      </ul>
      <p v-if="openEntries.length > MAX_SHOWN" class="mt-1 text-sm text-muted">
        {{ openEntries.length - MAX_SHOWN }} trade lagi ada di Jurnal.
      </p>
    </template>
    <RouterLink
      :to="{ name: 'journal' }"
      class="mt-1 inline-flex min-h-11 items-center font-semibold text-accent underline hover:text-accent-strong active:no-underline"
    >
      Buka Jurnal
    </RouterLink>
  </section>
</template>
