import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'

import { brokerKey, loadBrokerSummary, readBrokerSummaries } from '@/repositories/brokerRepository'
import type { BrokerSummary, FlowPeriod } from '@/schemas/broker'

export const useBrokerStore = defineStore('brokers', () => {
  const summaries = shallowRef(new Map<string, BrokerSummary>())
  const failure = ref<{ key: string; message: string } | null>(null)
  const loadingKey = ref<string | null>(null)

  const keep = (found: BrokerSummary[]) => {
    summaries.value = new Map([
      ...summaries.value,
      ...found.map((summary) => [brokerKey(summary.code, summary.period), summary] as const),
    ])
  }

  const loadSaved = async () => keep(await readBrokerSummaries())

  const get = (code: string, period: FlowPeriod) =>
    summaries.value.get(brokerKey(code, period)) ?? null

  // Only on request: each call uses up a part of the daily quota.
  async function load(code: string, period: FlowPeriod) {
    const key = brokerKey(code, period)
    loadingKey.value = key
    failure.value = null
    try {
      keep([await loadBrokerSummary(code, period)])
    } catch (cause) {
      failure.value = { key, message: cause instanceof Error ? cause.message : String(cause) }
    } finally {
      loadingKey.value = null
    }
  }

  return { summaries, failure, loadingKey, loadSaved, get, load }
})
