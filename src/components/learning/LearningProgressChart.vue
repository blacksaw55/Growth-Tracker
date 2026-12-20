<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import BarChart from '@/components/common/BarChart.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import type { BarSeries } from '@/types/chart'
import { chartTheme } from '@/utils/chartTheme'
import { formatWeekdayLong, parseISODate } from '@/utils/date'
import { formatDuration, formatHours, formatMinutes, percent } from '@/utils/progress'

const { studyWeek, weekStudySeconds, weeklyCapacityMinutes, totalStudySeconds } = storeToRefs(useLearningStore())

const { challenge } = storeToRefs(usePreferencesStore())

/** Days this week that count: started, and not before the challenge began. */
const trackedDays = computed(() => studyWeek.value.filter((d) => !d.isFuture && d.date >= challenge.value.startDate).length)

const toHours = (seconds: number) => Math.round((seconds / 3600) * 100) / 100

const series = computed<BarSeries[]>(() => [
  {
    label: 'Planned',
    data: studyWeek.value.map((d) => toHours(d.plannedMinutes * 60)),
    color: chartTheme.grid,
    hoverColor: '#2f2f37',
  },
  {
    label: 'Studied',
    data: studyWeek.value.map((d) => (d.isFuture ? null : toHours(d.studiedSeconds))),
    color: studyWeek.value.map((d) => (d.isToday ? chartTheme.accent : chartTheme.accentMuted)),
    hoverColor: chartTheme.accent,
  },
])

const yMax = computed(() => {
  const peak = Math.max(...series.value.flatMap((s) => s.data.map((v) => v ?? 0)), 1)
  return Math.ceil(peak * 2) / 2 + 0.5
})

const ariaLabel = computed(
  () =>
    'Study hours this week, planned versus studied. ' +
    studyWeek.value.map((d) => `${d.label}: ${formatDuration(d.studiedSeconds)} of ${formatMinutes(d.plannedMinutes)} planned`).join(', '),
)

function title(index: number): string {
  const day = studyWeek.value[index]
  return day ? formatWeekdayLong(parseISODate(day.date)) + (day.isToday ? ' · Today' : '') : ''
}

function label(seriesIndex: number, _value: number | null): string {
  return seriesIndex === 0 ? 'Planned' : 'Studied'
}

function footer(index: number): string[] {
  const day = studyWeek.value[index]
  if (!day) return []
  return [
    `Planned: ${day.plannedMinutes ? formatMinutes(day.plannedMinutes) : 'no slot'}`,
    `Studied: ${day.isFuture ? '—' : formatDuration(day.studiedSeconds)}`,
  ]
}
</script>

<template>
  <BaseCard title="Weekly learning hours" description="Studied (timer + logged) vs. planned study slots">
    <template #actions>
      <span class="flex items-center gap-3 text-xs text-ink-faint">
        <span class="flex items-center gap-1.5"><span class="size-2 rounded-sm bg-[#1f1f25] ring-1 ring-line-strong" aria-hidden="true" />Planned</span>
        <span class="flex items-center gap-1.5"><span class="size-2 rounded-sm bg-accent" aria-hidden="true" />Studied</span>
      </span>
    </template>

    <div class="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div class="rounded-lg border border-line bg-surface-2/40 p-3">
        <p class="text-xs text-ink-muted">This week</p>
        <p class="mt-1.5">
          <span class="text-lg font-semibold tabular-nums text-ink">{{ formatHours(weekStudySeconds) }}</span>
          <span class="ml-1 text-xs text-ink-faint">of {{ formatMinutes(weeklyCapacityMinutes) }}</span>
        </p>
        <ProgressBar class="mt-2.5" :value="percent(weekStudySeconds, weeklyCapacityMinutes * 60)" label="Weekly study hours vs. plan" />
      </div>
      <div class="rounded-lg border border-line bg-surface-2/40 p-3">
        <p class="text-xs text-ink-muted">Daily average</p>
        <p class="mt-1.5 text-lg font-semibold tabular-nums text-ink">
          {{ formatDuration(weekStudySeconds / Math.max(1, trackedDays)) }}
        </p>
        <p class="mt-1 text-[11px] text-ink-faint">over {{ trackedDays }} tracked {{ trackedDays === 1 ? 'day' : 'days' }} this week</p>
      </div>
      <div class="col-span-2 rounded-lg border border-line bg-surface-2/40 p-3 sm:col-span-1">
        <p class="text-xs text-ink-muted">All time</p>
        <p class="mt-1.5 text-lg font-semibold tabular-nums text-ink">{{ formatHours(totalStudySeconds) }}</p>
        <p class="mt-1 text-[11px] text-ink-faint">total recorded study time</p>
      </div>
    </div>

    <BarChart
      class="h-52 sm:h-60"
      :labels="studyWeek.map((d) => d.label)"
      :series="series"
      :y-max="yMax"
      :y-format="(v: number) => `${v} h`"
      :tooltip-title="title"
      :tooltip-label="label"
      :tooltip-footer="footer"
      :summary="ariaLabel"
    />
    <p v-if="totalStudySeconds === 0" class="mt-3 text-center text-xs text-ink-faint">
      No study time recorded yet. Start the timer or log time on a topic.
    </p>
  </BaseCard>
</template>
