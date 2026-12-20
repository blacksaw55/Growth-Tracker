<script setup lang="ts">
import { computed } from 'vue'
import BarChart from '@/components/common/BarChart.vue'
import type { BarSeries } from '@/types/chart'
import type { WeekDay } from '@/types/dashboard'
import { chartTheme } from '@/utils/chartTheme'
import { formatWeekdayLong, parseISODate } from '@/utils/date'
import { formatMinutes, percent } from '@/utils/progress'

const props = defineProps<{ days: WeekDay[] }>()

const values = computed(() =>
  props.days.map((day) => (day.activity ? percent(day.activity.tasksCompleted, day.activity.tasksPlanned) : null)),
)

const series = computed<BarSeries[]>(() => [
  {
    label: 'Daily completion',
    data: values.value,
    color: props.days.map((day) => (day.isToday ? chartTheme.accent : chartTheme.accentMuted)),
    hoverColor: chartTheme.accent,
  },
])

const ariaLabel = computed(
  () =>
    'Daily completion this week. ' +
    props.days.map((d, i) => `${d.label}${d.isToday ? ' (today)' : ''}: ${values.value[i] === null ? 'not tracked' : `${values.value[i]}%`}`).join(', '),
)

function title(index: number): string {
  const day = props.days[index]
  return day ? formatWeekdayLong(parseISODate(day.date)) + (day.isToday ? ' · Today' : '') : ''
}

function label(_series: number, value: number | null): string {
  return value === null ? 'Not tracked' : `Completion: ${value}%`
}

function footer(index: number): string[] {
  const activity = props.days[index]?.activity
  if (!activity) return []
  return [
    `Learning: ${activity.learningMinutes > 0 ? formatMinutes(activity.learningMinutes) : '—'}`,
    `Workout: ${activity.workoutPlanned ? (activity.workoutCompleted ? 'Done' : 'Not done') : activity.workoutCompleted ? 'Done (extra)' : 'Rest day'}`,
    `Meals: ${activity.mealsCompleted}/${activity.mealsPlanned}`,
  ]
}
</script>

<template>
  <BarChart
    class="h-52 sm:h-60"
    :labels="days.map((d) => d.label)"
    :series="series"
    :y-max="100"
    :y-step="25"
    :y-format="(v: number) => `${v}%`"
    :tooltip-title="title"
    :tooltip-label="label"
    :tooltip-footer="footer"
    :summary="ariaLabel"
  />
</template>
