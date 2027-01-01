<script setup lang="ts">
import { computed } from 'vue'

import { useWatchlistStore } from '@/stores/watchlist'

const { code } = defineProps<{ code: string }>()

const store = useWatchlistStore()
const isListed = computed(() => store.codes?.includes(code) ?? false)
</script>

<template>
  <button
    type="button"
    class="h-11 font-semibold text-accent underline hover:text-accent-strong active:no-underline"
    @click="store.toggle(code)"
  >
    {{ isListed ? 'Hapus dari watchlist' : 'Tambah ke watchlist' }}
    <span class="sr-only">, {{ code }}</span>
  </button>
</template>
