<script setup lang="ts">
import { LineChart as LineIcon } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import EmptyState from '@/components/common/EmptyState.vue'
import LineChart from '@/components/common/LineChart.vue'
import { weekStartOf } from '@/services/weight'
import { usePreferencesStore } from '@/stores/preferences'
import { useWeightStore } from '@/stores/weight'
import type { LineSeries } from '@/types/chart'
import { chartTheme } from '@/utils/chartTheme'
import { formatDayMonth, parseISODate } from '@/utils/date'

/** Daily weigh-ins (dots) with the weekly average (line) and the target. Only real entries are drawn. */
const { entries, weekly } = storeToRefs(useWeightStore())
const preferences = usePreferencesStore()
const { goals } = storeToRefs(preferences)
/** The target that applied on each weigh-in day (null = never recorded). */
const targets = computed(() => entries.value.map((e) => { const g = preferences.goalsOn(e.date); return g.known ? g.goals.targetWeightKg : null }))

const labels = computed(() => entries.value.map((e) => formatDayMonth(parseISODate(e.date))))
const series = computed<LineSeries[]>(() => {
  const weekAvg = new Map(weekly.value.map((w) => [w.start, w.averageKg]))
  return [
    { label: 'Weigh-in', data: entries.value.map((e) => e.weightKg), color: chartTheme.accentMuted },
    { label: 'Weekly average', data: entries.value.map((e) => weekAvg.get(weekStartOf(e.date)) ?? null), color: chartTheme.accent, points: false },
    { label: 'Target that day', data: targets.value, color: chartTheme.success, dashed: true, stepped: true },
  ]
})
const summary = computed(
  () => `Weight chart with ${entries.value.length} weigh-ins. Latest ${entries.value.at(-1)?.weightKg ?? '—'} kg, current target ${goals.value.targetWeightKg} kg.`,
)
</script>

<template>
  <EmptyState v-if="entries.length < 2" :icon="LineIcon" title="Not enough data for a trend yet" :description="entries.length ? 'Log one more weigh-in to start the chart.' : 'Log your first morning weigh-in to start tracking.'" />
  <div v-else>
    <LineChart class="h-56 sm:h-64" :labels="labels" :series="series" :summary="summary" :y-format="(v: number) => `${v} kg`" :tooltip-label="(i: number, v: number | null) => `${series[i]?.label}: ${v ?? '—'} kg`" />
    <p class="mt-2 flex flex-wrap gap-x-4 text-[11px] text-ink-faint">
      <span><span class="mr-1 inline-block size-2 rounded-full bg-accent/40" />Weigh-ins</span>
      <span><span class="mr-1 inline-block h-0.5 w-3 bg-accent align-middle" />Weekly average</span>
      <span><span class="mr-1 inline-block h-0.5 w-3 border-t border-dashed border-success align-middle" />Target that day</span>
      <span v-if="targets.includes(null)">Earlier targets weren’t recorded, so the line starts later.</span>
    </p>
  </div>
</template>
