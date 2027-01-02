<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'

import { useScreenerStore } from '@/stores/screener'

const { codes } = defineProps<{ codes: string[] }>()
const emit = defineEmits<{ refresh: [] }>()

const store = useScreenerStore()
const { failures, progress } = storeToRefs(store)

const isScanned = computed(() => store.hasScanned(codes))
const failedCodes = computed(() => {
  const failed = new Set(failures.value.map(({ code }) => code))
  return codes.filter((code) => failed.has(code))
})

function refresh() {
  emit('refresh')
  return store.scan(codes, { refresh: isScanned.value })
}

store.scan(codes)
onBeforeUnmount(store.cancel)
</script>

<template>
  <div>
    <div class="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
      <slot v-if="!progress"></slot>
      <template v-if="progress">
        <label for="scan-progress">
          Mengecek {{ progress.done }} dari {{ progress.total }} saham
        </label>
        <progress
          id="scan-progress"
          :value="progress.done"
          :max="progress.total"
          class="h-2 w-32 accent-accent sm:w-48"
        ></progress>
        <button type="button" class="min-h-11 link" @click="store.cancel">Batalkan</button>
      </template>
      <button v-else type="button" class="min-h-11 link" @click="refresh">
        {{ isScanned ? 'Perbarui harga' : 'Ambil harga lagi' }}
      </button>
    </div>
    <p role="status" class="sr-only">
      {{ progress ? 'Mengecek saham.' : isScanned ? 'Selesai mengecek saham.' : '' }}
    </p>
    <template v-if="!progress">
      <p v-if="!isScanned" class="mt-1">
        Pengambilan harga dibatalkan, jadi belum semua saham ada harganya.
      </p>
      <p v-else-if="failedCodes.length" role="alert" class="mt-1 font-semibold text-down">
        {{
          failedCodes.length === codes.length
            ? `Harga ${codes.length} saham gagal diambil.`
            : `Harga ${failedCodes.length} saham gagal diambil: ${failedCodes.join(', ')}.`
        }}
        Tekan Perbarui harga untuk coba lagi.
      </p>
    </template>
  </div>
</template>
