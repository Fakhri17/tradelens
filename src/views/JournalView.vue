<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import JournalForm from '@/components/JournalForm.vue'
import JournalItem from '@/components/JournalItem.vue'
import JournalStats from '@/components/JournalStats.vue'
import ShowMore from '@/components/ShowMore.vue'
import { strategyLabels } from '@/config/strategies'
import { toCsv } from '@/core/journal/journal'
import { toJakartaDate } from '@/core/market/calendar'
import type { JournalEntry } from '@/schemas/journal'
import type { StrategyName } from '@/schemas/strategy'
import { useJournalStore } from '@/stores/journal'
import { useSettingsStore } from '@/stores/settings'
import { downloadFile } from '@/utils/download'

const store = useJournalStore()
const { entries, error } = storeToRefs(store)
const { settings } = storeToRefs(useSettingsStore())

const edited = ref<JournalEntry | 'new' | null>(null)
const message = ref('')
const search = ref('')
const strategy = ref<StrategyName | ''>('')
const status = ref<'open' | 'closed' | ''>('')
const shownCount = ref(50)

const shownEntries = computed(() => {
  const text = search.value.trim().toUpperCase()
  return (entries.value ?? []).filter(
    (entry) =>
      entry.code.includes(text) &&
      (!strategy.value || entry.strategy === strategy.value) &&
      (!status.value || (entry.exit ? 'closed' : 'open') === status.value),
  )
})

function startEditing(entry: JournalEntry | 'new') {
  message.value = ''
  edited.value = entry
}

function finishEditing(code: string) {
  edited.value = null
  message.value = `Catatan ${code} tersimpan.`
}

async function remove({ id, code }: JournalEntry) {
  if (!window.confirm(`Hapus catatan ${code}? Catatan yang dihapus tidak bisa dikembalikan.`)) {
    return
  }
  try {
    await store.remove(id!)
    message.value = `Catatan ${code} dihapus.`
  } catch {
    message.value = `Catatan ${code} tidak bisa dihapus. Coba lagi.`
  }
}

function clearFilters() {
  search.value = ''
  strategy.value = ''
  status.value = ''
}

function downloadCsv() {
  // The byte order mark makes Excel read the file as UTF-8.
  const name = `jurnal-tradelens-${toJakartaDate(Date.now())}.csv`
  downloadFile(name, 'text/csv', `\uFEFF${toCsv(shownEntries.value)}`)
}

store.load()
</script>

<template>
  <h1 class="text-2xl font-bold">Jurnal</h1>
  <p class="mt-2 max-w-prose text-muted">
    Catatan trade yang benar-benar Anda lakukan, dihitung dari angka yang Anda isi. Jurnal hanya
    disimpan di browser ini, jadi
    <RouterLink
      :to="{ name: 'settings', hash: '#cadangan' }"
      class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
      >unduh cadangannya</RouterLink
    >
    secara berkala.
  </p>

  <JournalForm
    v-if="edited"
    :key="edited === 'new' ? 'new' : edited.id"
    class="mt-6"
    :entry="edited === 'new' ? null : edited"
    :settings="settings"
    @saved="finishEditing"
    @cancel="edited = null"
  />
  <button
    v-else
    type="button"
    class="mt-6 h-11 rounded bg-accent px-4 font-semibold text-on-accent hover:bg-accent-strong active:underline"
    @click="startEditing('new')"
  >
    Catat trade
  </button>
  <p role="status" class="mt-3 font-semibold">{{ message }}</p>

  <p v-if="error" role="alert" class="mt-4 max-w-prose font-semibold text-down">{{ error }}</p>
  <p v-else-if="!entries" role="status" class="mt-4 text-muted">Membuka jurnal.</p>
  <p v-else-if="!entries.length" class="mt-4 max-w-prose">
    Jurnal masih kosong. Catat trade pertama Anda, termasuk yang masih dipegang.
  </p>

  <template v-else>
    <JournalStats class="mt-6" :entries="entries" />

    <section class="mt-10" aria-labelledby="journal-list-title">
      <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="journal-list-title" class="text-lg font-bold">Daftar trade</h2>
        <button
          v-if="shownEntries.length"
          type="button"
          class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
          @click="downloadCsv"
        >
          Unduh {{ shownEntries.length }} catatan sebagai CSV
        </button>
      </div>
      <form
        class="mt-3 grid gap-4 border-y border-line py-4 sm:grid-cols-3"
        role="search"
        @submit.prevent
      >
        <div>
          <label for="journal-search" class="block text-sm text-muted">Cari kode</label>
          <input
            id="journal-search"
            v-model="search"
            type="search"
            autocomplete="off"
            spellcheck="false"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          />
        </div>
        <div>
          <label for="journal-strategy" class="block text-sm text-muted">Strategi</label>
          <select
            id="journal-strategy"
            v-model="strategy"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          >
            <option value="">Semua strategi</option>
            <option v-for="({ name }, key) in strategyLabels" :key="key" :value="key">
              {{ name }}
            </option>
          </select>
        </div>
        <div>
          <label for="journal-status" class="block text-sm text-muted">Status</label>
          <select
            id="journal-status"
            v-model="status"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          >
            <option value="">Semua status</option>
            <option value="open">Masih dipegang</option>
            <option value="closed">Sudah dijual</option>
          </select>
        </div>
      </form>

      <ul v-if="shownEntries.length">
        <JournalItem
          v-for="entry in shownEntries.slice(0, shownCount)"
          :key="entry.id"
          :entry="entry"
          @edit="startEditing(entry)"
          @remove="remove(entry)"
        />
      </ul>
      <div v-else class="mt-4">
        <p>Tidak ada catatan yang cocok dengan filter ini.</p>
        <button
          type="button"
          class="h-11 font-semibold text-accent underline hover:text-accent-strong active:no-underline"
          @click="clearFilters"
        >
          Hapus filter
        </button>
      </div>
      <ShowMore v-model="shownCount" :total="shownEntries.length" />
    </section>
  </template>
</template>
