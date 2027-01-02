<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, RouterView, START_LOCATION, useRouter } from 'vue-router'

import ThemeSelect from '@/components/ThemeSelect.vue'
import { useSettingsStore } from '@/stores/settings'
import { useWatchlistStore } from '@/stores/watchlist'

const pages = {
  dashboard: {
    label: 'Daftar saham',
    short: 'Saham',
    icon: 'M5 3h2v3h1v9H7v4H5v-4H4V6h1zM11 5h2v4h1v8h-1v4h-2v-4h-1V9h1zM17 2h2v4h1v6h-1v5h-2v-5h-1V6h1z',
  },
  screener: {
    label: 'Sinyal beli',
    short: 'Sinyal',
    icon: 'M5 2h2v20H5zM8 3h12l-3.5 4.5L20 12H8z',
  },
  watchlist: { label: 'Favorit', short: 'Favorit', icon: 'M6 2h12v20l-6-5-6 5z' },
  'lot-calculator': {
    label: 'Hitung lot',
    short: 'Hitung lot',
    icon: 'M5 2h14v20H5zM8 5v4h8V5zM8 12v2h2v-2zM11 12v2h2v-2zM14 12v2h2v-2zM8 16v2h2v-2zM11 16v2h2v-2zM14 16v2h2v-2z',
  },
  backtest: {
    label: 'Uji strategi',
    short: 'Uji strategi',
    icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM11 7h2v4.5l3 3-1.4 1.4-3.6-3.6z',
  },
  journal: {
    label: 'Jurnal',
    short: 'Jurnal',
    icon: 'M5 2h14v20H5zM8 6v2h8V6zM8 10v2h8v-2zM8 14v2h5v-2z',
  },
  settings: {
    label: 'Pengaturan',
    short: 'Pengaturan',
    icon: 'M4 5h7V3h3v6h-3V7H4zM16 5h4v2h-4zM4 11h2V9h3v6H6v-2H4zM11 11h9v2h-9zM4 17h7v-2h3v6h-3v-2H4zM16 17h4v2h-4z',
  },
} as const

const moreIcon = 'M4 5h16v2H4zM4 11h16v2H4zM4 17h16v2H4z'

const groups = [
  { title: 'Cari saham', names: ['dashboard', 'screener', 'watchlist'] },
  { title: 'Alat bantu', names: ['lot-calculator', 'backtest', 'journal'] },
  { title: 'Lainnya', names: ['settings'] },
] as const
const tabs = ['dashboard', 'screener', 'watchlist', 'journal'] as const
const more = ['lot-calculator', 'backtest', 'settings'] as const

const router = useRouter()
const hasPageFailed = ref(false)
const main = useTemplateRef('main')
const moreMenu = useTemplateRef('moreMenu')

useSettingsStore().load()

const watchlist = useWatchlistStore()
const { error: watchlistError } = storeToRefs(watchlist)
watchlist.load()

const focusMain = () => main.value?.focus({ preventScroll: true })

// Without this, keyboard and screen reader users stay on a link that belongs to the old page.
router.afterEach(async (to, from) => {
  moreMenu.value?.hidePopover()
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
</script>

<template>
  <div class="flex min-h-dvh flex-col lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
    <a
      href="#main"
      class="sr-only z-20 rounded-lg bg-accent font-semibold text-on-accent focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:px-4 focus:py-3"
      @click.prevent="focusMain"
    >
      Lewati ke isi halaman
    </a>

    <header
      class="px-4 pt-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:border-r lg:border-line lg:bg-surface lg:py-6"
    >
      <RouterLink
        :to="{ name: 'dashboard' }"
        class="inline-flex min-h-11 items-center text-xl font-extrabold tracking-tight text-accent hover:underline active:text-accent-strong lg:px-3"
      >
        TradeLens
      </RouterLink>

      <nav class="mt-4 hidden lg:block" aria-label="Utama">
        <div v-for="{ title, names } in groups" :key="title" class="mb-5">
          <p class="px-3 pb-1 text-sm text-muted">{{ title }}</p>
          <RouterLink
            v-for="name in names"
            :key="name"
            :to="{ name }"
            class="flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-soft active:text-accent aria-[current=page]:bg-soft aria-[current=page]:font-bold aria-[current=page]:text-accent"
          >
            <svg viewBox="0 0 24 24" class="size-5 fill-current" aria-hidden="true">
              <path :d="pages[name].icon" fill-rule="evenodd" />
            </svg>
            {{ pages[name].label }}
          </RouterLink>
        </div>
      </nav>

      <ThemeSelect class="mt-auto hidden px-3 lg:block" />
    </header>

    <div class="flex min-w-0 flex-1 flex-col">
      <main
        id="main"
        ref="main"
        tabindex="-1"
        class="mx-auto w-full flex-1 px-4 pt-3 pb-8 outline-none lg:px-8 lg:pt-8"
        :class="$route.meta.isWide ? 'max-w-[110rem]' : 'max-w-6xl'"
      >
        <p v-if="watchlistError" role="alert" class="mb-6 font-semibold text-down">
          {{ watchlistError }}
        </p>
        <div v-if="hasPageFailed" role="alert">
          <h1 class="text-2xl font-bold">Halaman gagal dibuka</h1>
          <p class="mt-2 max-w-prose">Cek koneksi internetmu, lalu muat ulang halaman ini.</p>
          <button type="button" class="mt-5 btn-primary" @click="reload">Muat ulang</button>
        </div>
        <RouterView v-else />
      </main>

      <footer class="border-t border-line">
        <p class="mx-auto max-w-6xl px-4 py-5 text-sm text-muted lg:px-8">
          TradeLens bantu kamu baca data, bukan menyuruh beli atau jual. Keputusan dan ordernya
          tetap di tanganmu, lewat aplikasi broker. Harga dari Yahoo Finance, tidak resmi dan bisa
          terlambat.
        </p>
      </footer>
    </div>

    <nav
      class="sticky bottom-0 z-10 grid grid-cols-5 border-t border-line bg-surface lg:hidden"
      aria-label="Utama"
    >
      <RouterLink
        v-for="name in tabs"
        :key="name"
        :to="{ name }"
        class="flex min-h-16 flex-col items-center justify-center gap-1 border-t-3 border-transparent text-xs text-muted active:text-accent aria-[current=page]:border-accent aria-[current=page]:font-bold aria-[current=page]:text-accent"
      >
        <svg viewBox="0 0 24 24" class="size-6 fill-current" aria-hidden="true">
          <path :d="pages[name].icon" fill-rule="evenodd" />
        </svg>
        {{ pages[name].short }}
      </RouterLink>
      <button
        type="button"
        popovertarget="more-menu"
        class="flex min-h-16 flex-col items-center justify-center gap-1 border-t-3 border-transparent text-xs text-muted active:text-accent"
      >
        <svg viewBox="0 0 24 24" class="size-6 fill-current" aria-hidden="true">
          <path :d="moreIcon" />
        </svg>
        Lainnya
      </button>
    </nav>

    <div
      id="more-menu"
      ref="moreMenu"
      popover
      class="inset-x-0 top-auto bottom-16 m-0 w-full max-w-none rounded-t-2xl border-t border-line bg-surface p-4 text-ink backdrop:bg-black/40"
    >
      <nav aria-label="Menu lainnya">
        <RouterLink
          v-for="name in more"
          :key="name"
          :to="{ name }"
          class="flex min-h-12 items-center gap-3 rounded-lg px-3 active:bg-soft aria-[current=page]:bg-soft aria-[current=page]:font-bold aria-[current=page]:text-accent"
        >
          <svg viewBox="0 0 24 24" class="size-6 fill-current" aria-hidden="true">
            <path :d="pages[name].icon" fill-rule="evenodd" />
          </svg>
          {{ pages[name].label }}
        </RouterLink>
      </nav>
      <ThemeSelect class="mt-3 px-3" />
    </div>
  </div>
</template>
