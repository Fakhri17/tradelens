import { storeToRefs } from 'pinia'

import { analyzeStock } from '@/core/flow/verdict'
import type { MarketData } from '@/schemas/market'
import type { StrategyName } from '@/schemas/strategy'
import { useBrokerStore } from '@/stores/brokers'
import { useMarketStore } from '@/stores/market'
import { useSettingsStore } from '@/stores/settings'

export function useInsight() {
  const brokers = useBrokerStore()
  const { conditions } = storeToRefs(useMarketStore())
  const { settings } = storeToRefs(useSettingsStore())
  brokers.loadSaved()

  return (data: MarketData, strategy: StrategyName, now: number) =>
    analyzeStock(
      strategy,
      data,
      brokers.get(data.code, 'bulan'),
      settings.value,
      conditions.value,
      now,
    )
}
