<script setup lang="ts">
import { computed, ref } from 'vue'

import { noteSchema } from '@/schemas/market'
import { useWatchlistStore } from '@/stores/watchlist'

const { code } = defineProps<{ code: string }>()

const store = useWatchlistStore()
const saved = computed(() => store.notes.get(code) ?? '')
const message = ref('')

async function save(event: Event) {
  const note = noteSchema.safeParse((event.target as HTMLInputElement).value)
  message.value = note.error?.issues[0]?.message ?? ''
  if (!note.success) return
  await store.saveNote(code, note.data)
  message.value = store.error ?? 'Catatan tersimpan.'
}
</script>

<template>
  <div>
    <label :for="`note-${code}`" class="block text-sm text-muted">Catatanmu soal {{ code }}</label>
    <input
      :id="`note-${code}`"
      :value="saved"
      type="text"
      maxlength="80"
      autocomplete="off"
      placeholder="Beli kalau turun ke bawah ..."
      class="mt-1 field placeholder:text-muted"
      @change="save"
    />
    <p role="status" class="mt-1 min-h-5 text-sm text-muted">{{ message }}</p>
  </div>
</template>
