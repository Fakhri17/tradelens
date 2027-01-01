import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/saham/BBCA' },
    {
      path: '/saham/:kode([A-Za-z]{4})',
      name: 'stock',
      component: () => import('@/views/StockDetailView.vue'),
      props: ({ params }) => ({ code: String(params.kode).toUpperCase() }),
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
