<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, RouterView, START_LOCATION, useRouter } from 'vue-router'

import { themeChoice } from '@/composables/useTheme'
import { useSettingsStore } from '@/stores/settings'
import { useWatchlistStore } from '@/stores/watchlist'

const pages = [
  { name: 'dashboard', label: 'Dashboard' },
  { name: 'screener', label: 'Screener' },
  { name: 'watchlist', label: 'Watchlist' },
  { name: 'backtest', label: 'Backtest' },
  { name: 'lot-calculator', label: 'Kalkulator lot' },
  { name: 'journal', label: 'Jurnal' },
  { name: 'settings', label: 'Pengaturan' },
]

const router = useRouter()
const code = ref('')
const isMenuOpen = ref(false)
const hasPageFailed = ref(false)
const menuButton = useTemplateRef('menuButton')
const main = useTemplateRef('main')

useSettingsStore().load()

const watchlist = useWatchlistStore()
const { error: watchlistError } = storeToRefs(watchlist)
watchlist.load()

const focusMain = () => main.value?.focus({ preventScroll: true })

// Without this, keyboard and screen reader users stay on a link that belongs to the old page.
router.afterEach(async (to, from) => {
  isMenuOpen.value = false
  hasPageFailed.value = false
  if (!from.matched.length || to.path === from.path) return
  await nextTick()
  focusMain()
})

// A new deploy removes the old page files, so a tab opened before it has to load the new version.
// The first page only shows a message, because a file that stays missing would reload it forever.
router.onError((error, to, from) => {
  if (from === START_LOCATION) hasPageFailed.value = true
  else window.location.assign(to.fullPath)
})

const reload = () => window.location.reload()

function closeMenu() {
  if (!isMenuOpen.value) return
  isMenuOpen.value = false
  menuButton.value?.focus()
}

async function openStock() {
  await router.push({ name: 'stock', params: { kode: code.value.toUpperCase() } })
  code.value = ''
}
</script>

<template>
  <div class="flex min-h-dvh flex-col lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
    <a
      href="#main"
      class="sr-only z-10 rounded bg-accent font-semibold text-on-accent focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:px-4 focus:py-3"
      @click.prevent="focusMain"
    >
      Lewati ke isi halaman
    </a>

    <header
      class="border-b border-line bg-surface px-4 py-2 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-r lg:border-b-0 lg:py-6"
      @keydown.esc="closeMenu"
    >
      <div class="flex items-center justify-between gap-4">
        <RouterLink
          :to="{ name: 'dashboard' }"
          class="flex min-h-11 items-center text-xl font-bold text-accent hover:underline active:text-accent-strong"
        >
          TradeLens
        </RouterLink>
        <button
          ref="menuButton"
          type="button"
          aria-controls="menu"
          :aria-expanded="isMenuOpen"
          class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong lg:hidden"
          @click="isMenuOpen = !isMenuOpen"
        >
          {{ isMenuOpen ? 'Tutup menu' : 'Menu' }}
        </button>
      </div>

      <div id="menu" class="pb-3 lg:block" :class="{ hidden: !isMenuOpen }">
        <nav
          class="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-4 lg:mt-4 lg:grid-cols-1"
          aria-label="Utama"
        >
          <RouterLink
            v-for="{ name, label } in pages"
            :key="name"
            :to="{ name }"
            class="flex min-h-11 items-center hover:underline active:text-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent aria-[current=page]:underline"
          >
            {{ label }}
          </RouterLink>
        </nav>

        <div class="mt-4 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-4 lg:grid">
          <form class="flex items-end gap-2 lg:grid" @submit.prevent="openStock">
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
                class="mt-1 h-11 w-32 rounded border border-muted bg-surface px-3 uppercase lg:w-full"
              />
            </div>
            <button
              type="submit"
              class="h-11 rounded bg-accent px-4 font-semibold text-on-accent hover:bg-accent-strong active:underline"
            >
              Lihat saham
            </button>
          </form>
          <div>
            <label for="theme" class="block text-sm text-muted">Tema</label>
            <select
              id="theme"
              v-model="themeChoice"
              class="mt-1 h-11 rounded border border-muted bg-surface px-3 lg:w-full"
            >
              <option value="system">Ikuti perangkat</option>
              <option value="light">Terang</option>
              <option value="dark">Gelap</option>
            </select>
          </div>
        </div>
      </div>
    </header>

    <div class="flex min-w-0 flex-1 flex-col">
      <main
        id="main"
        ref="main"
        tabindex="-1"
        class="mx-auto w-full max-w-5xl flex-1 px-4 py-8 outline-none lg:px-8"
      >
        <p v-if="watchlistError" role="alert" class="mb-6 font-semibold text-down">
          {{ watchlistError }}
        </p>
        <div v-if="hasPageFailed" role="alert">
          <h1 class="text-2xl font-bold">Halaman gagal dimuat</h1>
          <p class="mt-2 max-w-prose">Periksa koneksi internet, lalu muat ulang halaman ini.</p>
          <button
            type="button"
            class="mt-5 h-11 rounded bg-accent px-4 font-semibold text-on-accent hover:bg-accent-strong active:underline"
            @click="reload"
          >
            Muat ulang
          </button>
        </div>
        <RouterView v-else />
      </main>

      <footer class="border-t border-line">
        <p class="mx-auto max-w-5xl px-4 py-5 text-sm text-muted lg:px-8">
          TradeLens membantu menganalisis data, bukan memberi rekomendasi beli atau jual. Order
          tetap Anda pasang sendiri lewat broker.
        </p>
      </footer>
    </div>
  </div>
</template>
