<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import { periodLabels, phaseLabels } from '@/config/flow'
import { analyzeBrokers, periodDays } from '@/core/flow/brokers'
import {
  flowLimits,
  FLOW_DAYS,
  getPastOutcome,
  OUTCOME_DAYS,
  summarizeFlow,
} from '@/core/flow/moneyFlow'
import type { StockInsight, Tone } from '@/core/flow/verdict'
import { getClosedCandles } from '@/core/market/dataStatus'
import { brokerKey } from '@/repositories/brokerRepository'
import { flowPeriodSchema, type FlowPeriod } from '@/schemas/broker'
import type { MarketData } from '@/schemas/market'
import { useBrokerStore } from '@/stores/brokers'
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatRupiah,
  formatRupiahWords,
  formatSignedPercent,
} from '@/utils/format'
import { describeCheck, explainStance, stanceOf } from '@/utils/insight'
import BrokerTable from './BrokerTable.vue'
import FlowGauge from './FlowGauge.vue'
import SparkLine from './SparkLine.vue'

const { data, insight } = defineProps<{ data: MarketData; insight: StockInsight | null }>()

const MIN_OUTCOMES = 5

const marks: Record<Tone, { color: string; path: string }> = {
  good: { color: 'text-up', path: 'M4 12.5 9.5 18 20 6.5' },
  caution: { color: 'text-accent', path: 'M12 5v9M12 18v1.5' },
  bad: { color: 'text-down', path: 'M6 6l12 12M18 6 6 18' },
}

const brokers = useBrokerStore()
const { failure, loadingKey } = storeToRefs(brokers)
const period = ref<FlowPeriod>('bulan')

const checkGroups = computed(() => {
  const checks = insight?.checks ?? []
  return [
    { title: 'Yang mendukung', checks: checks.filter(({ tone }) => tone === 'good') },
    { title: 'Yang perlu diwaspadai', checks: checks.filter(({ tone }) => tone !== 'good') },
  ].filter((group) => group.checks.length)
})

const planRows = computed(() => {
  if (!insight?.plan || !insight.lots || insight.stance === 'avoid') return []
  const { entry, stop, target } = insight.plan
  const { lots, loss, lossPrice, usedCapital } = insight.lots
  const change = (price: number) =>
    `${formatRupiah(price)} (${formatSignedPercent(price / entry - 1)})`
  return [
    { label: 'Harga beli', value: formatRupiah(entry) },
    stop === null
      ? { label: 'Kalau besok dibuka turun', value: change(lossPrice) }
      : { label: 'Batas rugi', value: change(stop) },
    ...(target === null ? [] : [{ label: 'Target jual', value: change(target) }]),
    lots
      ? {
          label: 'Paling banyak',
          value: `${formatNumber(lots)} lot, ${formatRupiahWords(usedCapital)}`,
        }
      : { label: 'Paling banyak', value: '0 lot, lewat batas risikomu' },
    ...(lots ? [{ label: 'Kira-kira rugi kalau salah', value: formatRupiahWords(loss) }] : []),
  ]
})

const closed = computed(() => getClosedCandles(data))
const flow = computed(() => summarizeFlow(closed.value, periodDays[period.value]))
const strongAt = computed(() => flowLimits.strong / Math.sqrt(periodDays[period.value] / FLOW_DAYS))

const monthPhase = computed(() => summarizeFlow(closed.value)?.phase ?? null)
const outcome = computed(() =>
  monthPhase.value && monthPhase.value !== 'unclear'
    ? getPastOutcome(closed.value, monthPhase.value)
    : null,
)

const brokerSummary = computed(() => brokers.get(data.code, period.value))
const brokerAnalysis = computed(() => brokerSummary.value && analyzeBrokers(brokerSummary.value))
const key = computed(() => brokerKey(data.code, period.value))
const isLoading = computed(() => loadingKey.value === key.value)
const brokerError = computed(() => (failure.value?.key === key.value ? failure.value.message : ''))
</script>

<template>
  <section
    class="divide-y divide-line rounded-xl border border-line bg-surface"
    aria-label="Bandarmologi"
  >
    <div class="p-4 sm:p-5">
      <h2 class="text-sm text-muted">Kesimpulan {{ data.code }}</h2>
      <template v-if="insight">
        <p class="mt-1 text-2xl font-extrabold tracking-tight">{{ stanceOf(insight) }}</p>
        <p class="mt-1">{{ explainStance(insight) }}</p>
        <div v-for="group in checkGroups" :key="group.title" class="mt-4">
          <h3 class="text-sm text-muted">{{ group.title }}</h3>
          <ul class="mt-1 space-y-1.5">
            <li
              v-for="check in group.checks"
              :key="check.name"
              class="grid grid-cols-[1.25rem_1fr] gap-2"
            >
              <svg
                viewBox="0 0 24 24"
                class="mt-1 size-4 fill-none stroke-current"
                :class="marks[check.tone].color"
                stroke-width="3.5"
                aria-hidden="true"
              >
                <path :d="marks[check.tone].path" />
              </svg>
              {{ describeCheck(check, insight) }}
            </li>
          </ul>
        </div>
        <template v-if="planRows.length">
          <h3 class="mt-5 text-sm text-muted">Hitungan kalau beli di harga ini</h3>
          <dl class="mt-1">
            <div
              v-for="{ label, value } in planRows"
              :key="label"
              class="flex justify-between gap-4 border-b border-line py-1.5 last:border-b-0"
            >
              <dt>{{ label }}</dt>
              <dd class="text-right font-semibold">{{ value }}</dd>
            </div>
          </dl>
        </template>
        <p class="mt-3 text-sm text-muted">
          Kesimpulan ini aturan sederhana yang untung-ruginya belum diuji. Modal dan batas risikonya
          dari <RouterLink :to="{ name: 'settings' }" class="link">Pengaturan</RouterLink>.
        </p>
      </template>
      <p v-else class="mt-1">
        Harganya masih yang lama, jadi belum bisa disimpulkan. Coba perbarui harganya.
      </p>
    </div>

    <fieldset class="p-4 sm:p-5">
      <legend class="sr-only">Periode</legend>
      <div class="grid grid-cols-3 overflow-hidden rounded-lg border border-muted">
        <label
          v-for="name in flowPeriodSchema.options"
          :key="name"
          class="flex min-h-11 items-center justify-center border-l border-muted px-2 font-semibold first:border-l-0 hover:bg-soft has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-3 has-focus-visible:-outline-offset-4 has-focus-visible:outline-ink"
        >
          <input v-model="period" type="radio" name="flow-period" :value="name" class="sr-only" />
          {{ periodLabels[name] }}
        </label>
      </div>
    </fieldset>

    <div class="p-4 sm:p-5">
      <h2 class="font-bold">Jejak volume</h2>
      <p class="text-sm text-muted">
        Perkiraan dari harga dan volume {{ periodDays[period] }} hari bursa, bukan data broker.
      </p>
      <template v-if="flow">
        <FlowGauge
          class="mt-3"
          :strength="flow.strength"
          :strong-at="strongAt"
          :level="flow.level"
        />
        <p class="mt-3">
          <strong>{{ phaseLabels[flow.phase].name }}.</strong> {{ phaseLabels[flow.phase].meaning }}
        </p>
        <dl class="mt-3 grid grid-cols-2 gap-4">
          <div>
            <dt class="text-sm text-muted">Harga</dt>
            <dd class="font-semibold">{{ formatSignedPercent(flow.priceChange) }}</dd>
            <dd><SparkLine :values="flow.closes" class="mt-1 w-full text-muted" /></dd>
          </div>
          <div>
            <dt class="text-sm text-muted">Arus volume</dt>
            <dd class="font-semibold">
              {{ formatPercent(Math.abs(flow.strength)) }} ke sisi
              {{ flow.strength < 0 ? 'jual' : 'beli' }}
            </dd>
            <dd><SparkLine :values="flow.cumulativeFlow" class="mt-1 w-full text-muted" /></dd>
          </div>
        </dl>
        <p class="mt-3 text-sm">
          Rata-rata harga transaksinya {{ formatRupiah(Math.round(flow.averagePrice)) }}.
        </p>
      </template>
      <p v-else class="mt-2">Riwayat transaksinya belum cukup untuk periode ini.</p>
    </div>

    <div v-if="monthPhase" class="p-4 sm:p-5">
      <h2 class="font-bold">Dulu, waktu tandanya sama</h2>
      <template v-if="outcome">
        <p class="mt-1">
          {{ data.code }} pernah {{ outcome.count }} kali mulai
          <strong>{{ phaseLabels[monthPhase!].name.toLowerCase() }}</strong> dalam sekitar 2 tahun.
          {{ OUTCOME_DAYS }} hari bursa setelahnya, harganya naik
          <strong>{{ outcome.risenCount }} kali</strong>, dengan hasil tengah
          <strong>{{ formatSignedPercent(outcome.median) }}</strong>.
        </p>
        <p class="mt-2 text-sm text-muted">
          Pembanding: di hari mana pun, harganya naik
          {{ formatPercent(outcome.usualRisenShare) }} dari waktu itu, hasil tengahnya
          {{ formatSignedPercent(outcome.usualMedian) }}.
          <template v-if="outcome.count < MIN_OUTCOMES">
            Baru {{ outcome.count }} kejadian, terlalu sedikit untuk jadi pegangan.
          </template>
          Belum dipotong biaya.
        </p>
      </template>
      <p v-else class="mt-1">
        {{
          monthPhase === 'unclear'
            ? 'Tanda 20 harinya belum jelas, jadi belum ada yang bisa dibandingkan.'
            : 'Belum pernah ada kejadian serupa yang hasilnya sudah terlihat.'
        }}
      </p>
    </div>

    <div class="p-4 sm:p-5">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 class="font-bold">Ringkasan broker</h2>
        <p v-if="brokerSummary" class="text-sm text-muted">
          {{ formatDate(brokerSummary.from) }} sampai {{ formatDate(brokerSummary.to) }}
        </p>
      </div>
      <BrokerTable v-if="brokerAnalysis" class="mt-3" :analysis="brokerAnalysis" />
      <p v-else-if="brokerSummary" class="mt-1">Tidak ada transaksi broker di periode ini.</p>
      <p v-else class="mt-1">
        Siapa yang beli dan jual {{ data.code }} dalam {{ periodLabels[period] }}. Datanya dari
        IndexAlpha dan butuh API key di server.
      </p>
      <p v-if="brokerError" role="alert" class="mt-3 font-semibold text-down">{{ brokerError }}</p>
      <button
        type="button"
        class="mt-3 btn-outline"
        :disabled="isLoading"
        @click="brokers.load(data.code, period)"
      >
        {{ isLoading ? 'Mengambil data broker' : brokerSummary ? 'Perbarui' : 'Ambil data broker' }}
      </button>
      <p class="mt-2 text-sm text-muted">Sekali ambil memakai 1 jatah permintaan.</p>
    </div>
  </section>
</template>
