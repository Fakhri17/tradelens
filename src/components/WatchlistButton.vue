<script setup lang="ts">
import { computed } from 'vue'

import { useWatchlistStore } from '@/stores/watchlist'

const { code, compact = false } = defineProps<{ code: string; compact?: boolean }>()

const store = useWatchlistStore()
const isListed = computed(() => store.codes?.includes(code) ?? false)
</script>

<template>
  <button
    type="button"
    class="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg font-semibold text-accent hover:bg-soft active:text-accent-strong"
    :class="{ 'px-3': !compact }"
    @click="store.toggle(code)"
  >
    <svg
      viewBox="0 0 24 24"
      class="size-5 stroke-current"
      :class="isListed ? 'fill-current' : 'fill-none'"
      aria-hidden="true"
    >
      <path d="M6 3h12v18l-6-5-6 5z" stroke-width="2" stroke-linejoin="round" />
    </svg>
    <span :class="{ 'sr-only': compact }">
      {{ isListed ? 'Tersimpan' : 'Simpan' }}<span class="sr-only"> di favorit, {{ code }}</span>
    </span>
  </button>
</template>
