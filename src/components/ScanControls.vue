<script setup lang="ts">
import { computed, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'

import { useScreenerStore } from '@/stores/screener'

const { codes } = defineProps<{ codes: string[] }>()

const store = useScreenerStore()
const { failures, progress } = storeToRefs(store)

const isScanned = computed(() => store.hasScanned(codes))
const failedCodes = computed(() => {
  const failed = new Set(failures.value.map(({ code }) => code))
  return codes.filter((code) => failed.has(code))
})

store.scan(codes)
onBeforeUnmount(store.cancel)
</script>

<template>
  <div>
    <div class="min-h-19">
      <div v-if="progress">
        <label for="scan-progress">
          Mengambil harga, {{ progress.done }} dari {{ progress.total }} saham selesai.
        </label>
        <div class="mt-2 flex flex-wrap items-center gap-4">
          <progress
            id="scan-progress"
            :value="progress.done"
            :max="progress.total"
            class="h-3 w-64 max-w-full accent-accent"
          ></progress>
          <button
            type="button"
            class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
            @click="store.cancel"
          >
            Batalkan
          </button>
        </div>
      </div>
      <button
        v-else
        type="button"
        class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
        @click="store.scan(codes, { refresh: isScanned })"
      >
        {{ isScanned ? 'Muat ulang data' : `Periksa ${codes.length} saham` }}
      </button>
    </div>
    <p role="status" class="sr-only">
      {{ progress ? 'Mengambil harga saham.' : isScanned ? 'Pemeriksaan selesai.' : '' }}
    </p>
    <template v-if="!progress">
      <p v-if="!isScanned" class="mt-2">Pemeriksaan dibatalkan, jadi belum ada hasil.</p>
      <p v-else-if="failedCodes.length" role="alert" class="font-semibold text-down">
        Data {{ failedCodes.length }} saham gagal diambil: {{ failedCodes.join(', ') }}. Yang data
        sebelumnya masih berlaku tetap dihitung. Tekan Muat ulang data untuk mencoba lagi.
      </p>
    </template>
  </div>
</template>
