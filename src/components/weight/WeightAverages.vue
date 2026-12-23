<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useWeightStore } from '@/stores/weight'
import type { PeriodAverage } from '@/types/weight'

/** Weekly and monthly averages with the change from the previous period. */
const { weekly, monthly } = storeToRefs(useWeightStore())
const recentWeeks = computed(() => [...weekly.value].reverse().slice(0, 8))
const recentMonths = computed(() => [...monthly.value].reverse().slice(0, 4))

const change = (p: PeriodAverage) => (p.changeKg === null ? '—' : `${p.changeKg > 0 ? '+' : ''}${p.changeKg.toFixed(2)} kg`)
const tone = (p: PeriodAverage) => (p.changeKg === null ? 'text-ink-faint' : p.changeKg > 0 ? 'text-success' : 'text-ink-muted')
</script>

<template>
  <div class="grid gap-4 md:grid-cols-2">
    <section v-for="group in [{ title: 'Weekly averages', rows: recentWeeks }, { title: 'Monthly comparison', rows: recentMonths }]" :key="group.title">
      <h3 class="mb-2 text-xs font-medium text-ink-muted">{{ group.title }}</h3>
      <p v-if="!group.rows.length" class="rounded-lg border border-dashed border-line-strong px-3 py-4 text-center text-xs text-ink-faint">No weigh-ins yet.</p>
      <table v-else class="w-full text-sm">
        <thead class="sr-only">
          <tr><th>Period</th><th>Average</th><th>Change</th></tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="row in group.rows" :key="row.start">
            <td class="py-2 text-ink-muted">{{ row.label }} <span class="text-[11px] text-ink-faint">· {{ row.entries }} weigh-in{{ row.entries === 1 ? '' : 's' }}</span></td>
            <td class="py-2 text-right tabular-nums text-ink">{{ row.averageKg.toFixed(1) }} kg</td>
            <td class="w-24 py-2 text-right text-xs tabular-nums" :class="tone(row)">{{ change(row) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
