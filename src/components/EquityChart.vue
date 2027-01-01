<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import {
  AreaSeries,
  createChart,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts'

import type { EquityPoint } from '@/core/metrics/metrics'
import { formatDate, formatSignedPercent } from '@/utils/format'

const { name, equity, buyAndHold } = defineProps<{
  name: string
  equity: EquityPoint[]
  buyAndHold: EquityPoint[]
}>()

const container = useTemplateRef('container')
const shownIndex = ref(-1)
const readout = computed(() => {
  const point = equity.at(shownIndex.value)
  const comparison = buyAndHold.at(shownIndex.value)
  if (!point) return []
  return [
    { label: 'Tanggal', value: formatDate(point.date) },
    { label: name, value: formatSignedPercent(point.netReturn), line: 'bg-strategy' },
    {
      label: 'Beli dan tahan',
      value: comparison ? formatSignedPercent(comparison.netReturn) : 'Tidak ada',
      line: 'bg-buy-hold',
    },
    { label: `Drawdown ${name}`, value: formatSignedPercent(point.drawdownRatio) },
  ]
})

let chart: IChartApi | undefined
let strategySeries: ISeriesApi<'Line'> | undefined
let buyAndHoldSeries: ISeriesApi<'Line'> | undefined
let drawdownSeries: ISeriesApi<'Area'> | undefined

function renderSeries() {
  const toLine = (points: EquityPoint[], key: 'netReturn' | 'drawdownRatio') =>
    points.map((point) => ({ time: point.date, value: point[key] }))
  buyAndHoldSeries?.setData(toLine(buyAndHold, 'netReturn'))
  strategySeries?.setData(toLine(equity, 'netReturn'))
  drawdownSeries?.setData(toLine(equity, 'drawdownRatio'))
  chart?.timeScale().fitContent()
}

onMounted(() => {
  if (!container.value) return
  const styles = getComputedStyle(document.documentElement)
  const color = (name: string) => styles.getPropertyValue(`--color-${name}`).trim()

  chart = createChart(container.value, {
    autoSize: true,
    layout: {
      background: { color: color('surface') },
      textColor: color('muted'),
      fontFamily: getComputedStyle(container.value).fontFamily,
      panes: { separatorColor: color('line'), enableResize: false },
    },
    grid: { vertLines: { visible: false }, horzLines: { color: color('line') } },
    rightPriceScale: { borderColor: color('line') },
    timeScale: { borderColor: color('line') },
    localization: { locale: 'id-ID', dateFormat: 'dd MMM yyyy' },
    handleScroll: false,
    handleScale: false,
  })

  const options = {
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: false,
    priceFormat: { type: 'custom', minMove: 0.0001, formatter: formatSignedPercent },
  } as const
  buyAndHoldSeries = chart.addSeries(LineSeries, { ...options, color: color('buy-hold') })
  strategySeries = chart.addSeries(LineSeries, { ...options, color: color('strategy') })
  strategySeries.createPriceLine({
    price: 0,
    color: color('ink'),
    lineWidth: 1,
    axisLabelVisible: false,
  })
  drawdownSeries = chart.addSeries(
    AreaSeries,
    {
      ...options,
      invertFilledArea: true,
      lineColor: color('strategy'),
      topColor: `${color('strategy')}33`,
      bottomColor: `${color('strategy')}33`,
    },
    1,
  )
  chart.panes()[0]?.setStretchFactor(3)
  chart.panes()[1]?.setStretchFactor(1)
  chart.subscribeCrosshairMove(({ time }) => {
    shownIndex.value = equity.findIndex(({ date }) => date === time)
  })
  renderSeries()
})

watch(() => [equity, buyAndHold], renderSeries)

onBeforeUnmount(() => chart?.remove())
</script>

<template>
  <figure>
    <dl class="grid grid-cols-2 gap-x-4 gap-y-2 border-y border-line py-3 sm:grid-cols-4">
      <div v-for="{ label, value, line } in readout" :key="label">
        <dt class="text-sm whitespace-nowrap text-muted">
          {{ label }}
          <span v-if="line" class="ml-1 inline-block h-0.5 w-4 align-middle" :class="line"></span>
        </dt>
        <dd class="font-semibold">{{ value }}</dd>
      </div>
    </dl>
    <div ref="container" class="h-80 bg-surface sm:h-96"></div>
    <figcaption class="mt-2 text-sm text-muted">
      Panel atas: untung atau rugi bersih dibanding modal, dihitung tiap penutupan. Panel bawah:
      drawdown, yaitu turunnya modal {{ name }} dari titik tertingginya. Sentuh atau arahkan kursor
      ke grafik untuk melihat angka hari lain.
    </figcaption>
  </figure>
</template>
