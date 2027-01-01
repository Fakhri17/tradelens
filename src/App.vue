<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'

import { useSettingsStore } from '@/stores/settings'

const pages = [
  { name: 'backtest', label: 'Backtest' },
  { name: 'settings', label: 'Pengaturan' },
]

const router = useRouter()
const code = ref('')

useSettingsStore().load()

async function openStock() {
  await router.push({ name: 'stock', params: { kode: code.value.toUpperCase() } })
  code.value = ''
}
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header class="border-b border-line bg-surface">
      <div
        class="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-x-8 gap-y-3 px-4 py-4"
      >
        <nav class="flex items-center gap-x-6" aria-label="Utama">
          <RouterLink
            to="/"
            class="flex min-h-11 items-center text-xl font-bold text-accent hover:underline active:text-accent-strong"
          >
            TradeLens
          </RouterLink>
          <RouterLink
            v-for="{ name, label } in pages"
            :key="name"
            :to="{ name }"
            class="flex min-h-11 items-center hover:underline active:text-accent aria-[current=page]:font-semibold aria-[current=page]:underline"
          >
            {{ label }}
          </RouterLink>
        </nav>
        <form class="flex items-end gap-2" @submit.prevent="openStock">
          <div>
            <label for="stock-code" class="block text-sm text-muted">Kode saham, 4 huruf</label>
            <input
              id="stock-code"
              v-model="code"
              type="text"
              required
              maxlength="4"
              pattern="[A-Za-z]{4}"
              title="Isi 4 huruf, contohnya BBRI"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              class="mt-1 h-11 w-32 rounded border border-muted bg-surface px-3 uppercase"
            />
          </div>
          <button
            type="submit"
            class="h-11 rounded bg-accent px-4 font-semibold text-white hover:bg-accent-strong active:underline"
          >
            Lihat saham
          </button>
        </form>
      </div>
    </header>

    <main class="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <RouterView />
    </main>

    <footer class="border-t border-line">
      <p class="mx-auto max-w-5xl px-4 py-5 text-sm text-muted">
        TradeLens membantu menganalisis data, bukan memberi rekomendasi beli atau jual. Order tetap
        Anda pasang sendiri lewat broker.
      </p>
    </footer>
  </div>
</template>
