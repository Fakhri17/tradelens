<script setup lang="ts">
import type { groupByMonth } from '@/core/metrics/metrics'
import { formatMonth, formatSignedRupiah } from '@/utils/format'

const { months } = defineProps<{ months: ReturnType<typeof groupByMonth> }>()

const colorOf = (profit: number) => (profit > 0 ? 'text-up' : profit < 0 ? 'text-down' : '')
</script>

<template>
  <section aria-labelledby="month-title">
    <h3 id="month-title" class="font-bold">Hasil per bulan</h3>
    <table class="mt-2 w-full text-right">
      <thead class="text-sm text-muted">
        <tr class="border-b border-line">
          <th scope="col" class="py-2 text-left font-normal">Bulan jual</th>
          <th scope="col" class="py-2 font-normal">Transaksi</th>
          <th scope="col" class="py-2 font-normal">Hasil bersih</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="month in months" :key="month.date" class="border-b border-line">
          <th scope="row" class="py-2 text-left font-normal">
            {{ formatMonth(month.date) }}
          </th>
          <td>{{ month.count }}</td>
          <td class="font-semibold" :class="colorOf(month.netProfit)">
            {{ formatSignedRupiah(month.netProfit) }}
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
