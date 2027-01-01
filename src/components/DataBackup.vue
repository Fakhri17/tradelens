<script setup lang="ts">
import { ref, shallowRef } from 'vue'

import { toJakartaDate } from '@/core/market/calendar'
import { createBackup, restoreBackup } from '@/repositories/backupRepository'
import { backupSchema, type Backup } from '@/schemas/backup'
import { useBacktestStore } from '@/stores/backtest'
import { useJournalStore } from '@/stores/journal'
import { useSettingsStore } from '@/stores/settings'
import { useWatchlistStore } from '@/stores/watchlist'
import { downloadFile } from '@/utils/download'
import { formatDateTime } from '@/utils/format'

const stores = [useSettingsStore(), useWatchlistStore(), useJournalStore()]
const backtestStore = useBacktestStore()

// Shallow, because IndexedDB cannot store the proxies of a deep ref.
const chosen = shallowRef<{ backup: Backup; current: Backup } | null>(null)
const message = ref('')
const error = ref('')

function describe({ journal, watchlist, backtests }: Backup) {
  return `${journal.length} catatan jurnal, ${watchlist.length} saham watchlist, dan ${backtests.length} riwayat uji data akhir`
}

async function download() {
  message.value = ''
  error.value = ''
  try {
    const { backup, damagedCount } = await createBackup()
    const name = `cadangan-tradelens-${toJakartaDate(Date.now())}.json`
    downloadFile(name, 'application/json', JSON.stringify(backup, null, 2))
    message.value = `Cadangan berisi ${describe(backup)}, beserta pengaturan.`
    if (damagedCount) error.value = `${damagedCount} data rusak tidak bisa ikut dicadangkan.`
  } catch {
    error.value = 'Cadangan tidak bisa dibuat, karena penyimpanan browser ini tidak bisa dibaca.'
  }
}

async function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // Without this, choosing the same file again would not fire another event.
  const content = await file?.text()
  input.value = ''
  message.value = ''
  error.value = ''
  chosen.value = null
  if (content === undefined) return

  try {
    const backup = backupSchema.parse(JSON.parse(content))
    chosen.value = { backup, current: (await createBackup()).backup }
  } catch {
    error.value =
      'File ini bukan cadangan TradeLens yang utuh, jadi tidak dipakai. Data Anda tidak berubah.'
  }
}

async function restore() {
  if (!chosen.value) return
  const { backup } = chosen.value
  try {
    await restoreBackup(backup)
    await Promise.all([...stores.map((store) => store.load()), backtestStore.loadRecords()])
    message.value = `Data dipulihkan: ${describe(backup)}, beserta pengaturan.`
    chosen.value = null
  } catch {
    error.value = 'Cadangan tidak bisa dipulihkan. Data Anda tidak berubah.'
  }
}
</script>

<template>
  <section id="cadangan" class="max-w-2xl" aria-labelledby="backup-title">
    <h2 id="backup-title" class="text-lg font-bold">Cadangan data</h2>
    <p class="mt-1 max-w-prose">
      Jurnal, watchlist, pengaturan, dan riwayat uji data akhir hanya ada di browser ini, dan hilang
      kalau data browser dihapus. Simpan cadangannya di tempat lain.
    </p>

    <button
      type="button"
      class="mt-4 h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
      @click="download"
    >
      Unduh cadangan
    </button>

    <div class="mt-6">
      <label for="backup-file" class="block font-semibold">Pulihkan dari file cadangan</label>
      <input
        id="backup-file"
        type="file"
        accept="application/json,.json"
        class="mt-1 block min-h-11 max-w-full py-2 file:mr-3 file:h-11 file:cursor-pointer file:rounded file:border file:border-accent file:bg-transparent file:px-4 file:font-semibold file:text-accent hover:file:bg-accent hover:file:text-on-accent"
        @change="choose"
      />
    </div>

    <div v-if="chosen" role="alert" class="mt-4 border-y border-line py-4">
      <p>
        File dari {{ formatDateTime(chosen.backup.exportedAt) }}: {{ describe(chosen.backup) }}.
      </p>
      <p class="mt-2">
        <strong>Semua data sekarang akan diganti dan tidak bisa dikembalikan</strong>, termasuk
        pengaturan: {{ describe(chosen.current) }}.
      </p>
      <div class="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          class="h-11 rounded bg-accent px-4 font-semibold text-on-accent hover:bg-accent-strong active:underline"
          @click="restore"
        >
          Ganti data sekarang
        </button>
        <button
          type="button"
          class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
          @click="chosen = null"
        >
          Batal
        </button>
      </div>
    </div>

    <p role="status" class="mt-3">{{ message }}</p>
    <p role="alert" class="font-semibold text-down">{{ error }}</p>
  </section>
</template>
