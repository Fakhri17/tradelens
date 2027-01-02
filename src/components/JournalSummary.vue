<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import { useJournalStore } from '@/stores/journal'
import { formatNumber } from '@/utils/format'

const store = useJournalStore()
const { entries, error } = storeToRefs(store)

const openEntries = computed(() => (entries.value ?? []).filter(({ exit }) => !exit))

store.load()
</script>

<template>
  <p v-if="error" role="alert" class="font-semibold text-down">{{ error }}</p>
  <section
    v-else-if="openEntries.length"
    class="flex flex-wrap items-center gap-x-5"
    aria-labelledby="journal-summary-title"
  >
    <h2 id="journal-summary-title" class="font-bold">Yang masih kamu pegang</h2>
    <RouterLink
      v-for="entry in openEntries"
      :key="entry.id"
      :to="{ name: 'stock', params: { kode: entry.code }, query: { strategi: entry.strategy } }"
      class="inline-flex min-h-11 items-center link"
    >
      {{ entry.code }}, {{ formatNumber(entry.lots) }} lot
    </RouterLink>
    <RouterLink :to="{ name: 'journal' }" class="inline-flex min-h-11 items-center link">
      Buka jurnal
    </RouterLink>
  </section>
</template>
