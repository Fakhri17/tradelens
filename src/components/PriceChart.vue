<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import {
  CandlestickSeries,
  createChart,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts'

import type { Candle } from '@/schemas/market'
import { formatCompact, formatDate, formatNumber } from '@/utils/format'

const { candles } = defineProps<{ candles: Candle[] }>()

const container = useTemplateRef('container')
const hoveredCandle = shallowRef<Candle>()
const readout = computed(() => {
  const candle = hoveredCandle.value ?? candles.at(-1)
  if (!candle) return []
  return [
    ['Tanggal', formatDate(candle.date)],
    ['Buka', formatNumber(candle.open)],
    ['Tertinggi', formatNumber(candle.high)],
    ['Terendah', formatNumber(candle.low)],
    ['Tutup', formatNumber(candle.close)],
    ['Volume', formatCompact(candle.volume)],
  ]
})

let chart: IChartApi | undefined
let priceSeries: ISeriesApi<'Candlestick'> | undefined
let volumeSeries: ISeriesApi<'Histogram'> | undefined

function renderCandles() {
  priceSeries?.setData(
    candles.map(({ date, open, high, low, close }) => ({ time: date, open, high, low, close })),
  )
  volumeSeries?.setData(candles.map(({ date, volume }) => ({ time: date, value: volume })))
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
    handleScroll: { vertTouchDrag: false },
  })

  priceSeries = chart.addSeries(CandlestickSeries, {
    upColor: color('surface'),
    borderUpColor: color('up'),
    wickUpColor: color('up'),
    downColor: color('down'),
    borderDownColor: color('down'),
    wickDownColor: color('down'),
    priceLineColor: color('accent'),
    priceFormat: { type: 'custom', minMove: 1, formatter: formatNumber },
  })
  volumeSeries = chart.addSeries(
    HistogramSeries,
    {
      color: color('volume'),
      priceFormat: { type: 'custom', minMove: 1, formatter: formatCompact },
      priceLineVisible: false,
      lastValueVisible: false,
    },
    1,
  )
  chart.panes()[0]?.setStretchFactor(3)
  chart.panes()[1]?.setStretchFactor(1)
  chart.subscribeCrosshairMove(({ time }) => {
    hoveredCandle.value = candles.find(({ date }) => date === time)
  })
  renderCandles()
})

watch(() => candles, renderCandles)

onBeforeUnmount(() => chart?.remove())
</script>

<template>
  <figure>
    <dl class="grid grid-cols-3 gap-x-4 gap-y-2 border-y border-line py-3 sm:grid-cols-6">
      <div v-for="[label, value] in readout" :key="label">
        <dt class="text-sm text-muted">{{ label }}</dt>
        <dd class="font-semibold">{{ value }}</dd>
      </div>
    </dl>
    <div ref="container" class="h-96 bg-surface sm:h-[30rem]"></div>
    <figcaption class="mt-2 text-sm text-muted">
      Badan kosong hijau: harga tutup di atas atau sama dengan harga buka. Badan isi merah: tutup di
      bawah buka. Batang abu-abu: volume dalam lembar. Sentuh atau arahkan kursor ke grafik untuk
      melihat angka hari lain.
    </figcaption>
  </figure>
</template>
