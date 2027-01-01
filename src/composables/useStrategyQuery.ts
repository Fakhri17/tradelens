import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { strategyNameSchema, type StrategyName } from '@/schemas/strategy'

export function useStrategyQuery() {
  const route = useRoute()
  const router = useRouter()
  return computed<StrategyName>({
    get: () => strategyNameSchema.safeParse(route.query.strategi).data ?? 'swing',
    set: (strategi) => router.replace({ query: { ...route.query, strategi } }),
  })
}
