import { createRouter, createWebHistory } from 'vue-router'

import { stockCodeSchema } from '@/schemas/market'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash }
    return to.path === from.path ? false : { top: 0 }
  },
  routes: [
    {
      path: '/',
      name: 'dashboard',
      component: () => import('@/views/DashboardView.vue'),
      meta: { title: 'Daftar saham' },
    },
    {
      path: '/saham/:kode([A-Za-z]{4})',
      name: 'stock',
      component: () => import('@/views/StockDetailView.vue'),
      props: ({ params }) => ({ code: String(params.kode).toUpperCase() }),
      meta: { isWide: true },
    },
    {
      path: '/screener',
      name: 'screener',
      component: () => import('@/views/ScreenerView.vue'),
      meta: { title: 'Sinyal beli' },
    },
    {
      path: '/watchlist',
      name: 'watchlist',
      component: () => import('@/views/WatchlistView.vue'),
      meta: { title: 'Favorit', isWide: true },
    },
    {
      path: '/backtest',
      name: 'backtest',
      component: () => import('@/views/BacktestView.vue'),
      props: ({ query }) => ({ initialCode: stockCodeSchema.safeParse(query.kode).data ?? null }),
      meta: { title: 'Uji strategi' },
    },
    {
      path: '/kalkulator',
      name: 'lot-calculator',
      component: () => import('@/views/LotCalculatorView.vue'),
      meta: { title: 'Hitung lot' },
    },
    {
      path: '/jurnal',
      name: 'journal',
      component: () => import('@/views/JournalView.vue'),
      meta: { title: 'Jurnal' },
    },
    {
      path: '/pengaturan',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
      meta: { title: 'Pengaturan' },
    },
    {
      path: '/:path(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { title: 'Halaman tidak ditemukan' },
    },
  ],
})

router.afterEach(({ params, meta }) => {
  const page = meta.title ?? String(params.kode).toUpperCase()
  document.title = `${page} | TradeLens`
})

export default router
