<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useDashboardStore } from '@/stores/dashboard'
import { formatDayMonth, parseISODate } from '@/utils/date'
import { formatMinutes, percent } from '@/utils/progress'
import WeeklyActivityChart from './WeeklyActivityChart.vue'

const { week, weeklySummary } = storeToRefs(useDashboardStore())

const range = computed(() => {
  const first = week.value[0]
  const last = week.value[week.value.length - 1]
  return first && last ? `${formatDayMonth(parseISODate(first.date))} – ${formatDayMonth(parseISODate(last.date))}` : ''
})

const stats = computed(() => {
  const s = weeklySummary.value
  return [
    {
      label: 'Learning hours',
      value: formatMinutes(s.learningMinutes),
      detail: `of ${formatMinutes(s.learningTargetMinutes)} weekly goal`,
      progress: percent(s.learningMinutes, s.learningTargetMinutes),
    },
    {
      label: 'Gym sessions',
      value: String(s.workouts),
      detail: `of ${s.workoutsPlanned}`,
      progress: percent(s.workouts, s.workoutsPlanned),
    },
    {
      label: 'Diet consistency',
      value: `${s.dietConsistency}%`,
      detail: 'meals on plan',
      progress: s.dietConsistency,
    },
    {
      label: 'Weekly completion',
      value: `${s.completionPercent}%`,
      detail: `${s.daysTracked} ${s.daysTracked === 1 ? 'day' : 'days'} tracked`,
      progress: s.completionPercent,
    },
  ]
})
</script>

<template>
  <BaseCard title="Weekly overview" :description="`${range} · tracked data only`">
    <template #actions>
      <span class="flex items-center gap-1.5 text-xs text-ink-faint">
        <span class="size-2 rounded-sm bg-accent" aria-hidden="true" />
        Today
      </span>
    </template>

    <dl class="grid grid-cols-2 gap-3 md:grid-cols-4">
      <div v-for="stat in stats" :key="stat.label" class="rounded-lg border border-line bg-surface-2/40 p-3">
        <dt class="text-xs text-ink-muted">{{ stat.label }}</dt>
        <dd class="mt-1.5">
          <span class="text-lg font-semibold tabular-nums text-ink">{{ stat.value }}</span>
          <span class="ml-1 text-xs text-ink-faint">{{ stat.detail }}</span>
          <ProgressBar class="mt-2.5" :value="stat.progress" :label="stat.label" />
        </dd>
      </div>
    </dl>

    <div class="mt-5">
      <p class="mb-2 text-xs text-ink-faint">
        Daily completion
        <span v-if="weeklySummary.daysTracked < 7"> · days before the challenge started or still ahead aren’t shown</span>
      </p>
      <WeeklyActivityChart :days="week" />
    </div>
  </BaseCard>
</template>
