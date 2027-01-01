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
      path: '/:path(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
})

router.afterEach((to) => {
  const page =
    to.name === 'stock' ? String(to.params.kode).toUpperCase() : 'Halaman tidak ditemukan'
  document.title = `${page} | TradeLens`
})

export default router
