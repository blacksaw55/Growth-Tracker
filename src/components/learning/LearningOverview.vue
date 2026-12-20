<script setup lang="ts">
import { CalendarDays, Flame, Gauge, Hourglass, Route } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, type Component } from 'vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import StatCard from '@/components/common/StatCard.vue'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import { formatShortDate, parseISODate } from '@/utils/date'
import { formatDuration, formatHours, formatMinutes } from '@/utils/progress'

/**
 * Learning at a glance. Calendar time (challenge days elapsed) and task
 * progress (topics completed) are shown as separate numbers on purpose.
 * Five cards on wide screens, one compact panel on phones.
 */
const learning = useLearningStore()
const { roadmapWeek, currentMonth, currentWeek, inBuffer, overallProgress, totalStudySeconds, weekStudySeconds, weeklyGoal, streak, outlook } =
  storeToRefs(learning)
const { challenge, challengeProgress } = storeToRefs(usePreferencesStore())

interface Metric {
  key: string
  label: string
  value: string
  suffix?: string
  hint: string
  icon: Component
  progress?: number
  tone?: 'accent' | 'success'
  /** Colour for the compact view's value, for the outlook. */
  valueClass?: string
}

const phaseHint = computed(() => {
  if (challenge.value.phase === 'not-started') return `Starts ${formatShortDate(parseISODate(challenge.value.startDate))}`
  if (inBuffer.value) return `Buffer days · revision & mock interviews`
  return `Week ${roadmapWeek.value} of 16 · Month ${currentMonth.value}, week ${currentWeek.value}`
})

const outlookMetric = computed(() => {
  const o = outlook.value
  const day = o.finishDay ? `Day ${o.finishDay}` : ''
  switch (o.health) {
    case 'done':
      return { value: 'Complete', hint: 'Every topic is done', valueClass: 'text-success' }
    case 'on-track':
      return { value: 'On track', hint: `Roadmap planned to finish by ${day}`, valueClass: 'text-success' }
    case 'uses-buffer':
      return { value: 'Using buffer', hint: `Finishes ${day} — after the 16 core weeks`, valueClass: 'text-warning' }
    default:
      return {
        value: 'Behind',
        hint: `${formatMinutes(o.overflowMinutes)} doesn’t fit before Day ${challenge.value.totalDays}`,
        valueClass: 'text-red-300',
      }
  }
})

const metrics = computed<Metric[]>(() => [
  {
    key: 'day',
    label: 'Challenge day',
    value: challenge.value.phase === 'not-started' ? '—' : `Day ${challenge.value.currentDay}`,
    suffix: `of ${challenge.value.totalDays} · elapsed`,
    hint: phaseHint.value,
    icon: CalendarDays,
    progress: challengeProgress.value.percent,
  },
  {
    key: 'roadmap',
    label: 'Roadmap completed',
    value: `${overallProgress.value.percent}%`,
    suffix: 'of topics',
    hint: `${overallProgress.value.completed} completed · ${overallProgress.value.total - overallProgress.value.completed} pending`,
    icon: Route,
    progress: overallProgress.value.percent,
    tone: 'success',
  },
  {
    key: 'outlook',
    label: 'Plan outlook',
    value: outlookMetric.value.value,
    hint: outlookMetric.value.hint,
    icon: Gauge,
    valueClass: outlookMetric.value.valueClass,
  },
  {
    key: 'hours',
    label: 'Learning hours',
    value: formatHours(totalStudySeconds.value),
    suffix: 'total',
    hint: `This week ${formatDuration(weekStudySeconds.value)} of ${formatMinutes(weeklyGoal.value.goalMinutes)} goal`,
    icon: Hourglass,
    progress: weeklyGoal.value.percent,
  },
  {
    key: 'streak',
    label: 'Learning streak',
    value: String(streak.value.current),
    suffix: streak.value.current === 1 ? 'day' : 'days',
    hint: streak.value.best > 0 ? `Best: ${streak.value.best} ${streak.value.best === 1 ? 'day' : 'days'}` : 'Study today to start a streak',
    icon: Flame,
  },
])
</script>

<template>
  <section aria-label="Learning overview">
    <!-- Phones: one compact panel -->
    <dl class="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-line bg-surface p-4 sm:hidden">
      <div v-for="m in metrics" :key="m.key" :class="{ 'col-span-2': m.key === 'outlook' }">
        <dt class="flex items-center gap-1.5 text-[11px] text-ink-faint">
          <component :is="m.icon" class="size-3" aria-hidden="true" />{{ m.label }}
        </dt>
        <dd class="mt-0.5">
          <span class="text-base font-semibold tabular-nums" :class="m.valueClass ?? 'text-ink'">{{ m.value }}</span>
          <span v-if="m.suffix" class="text-xs text-ink-faint"> {{ m.suffix }}</span>
          <span class="block truncate text-[11px] text-ink-faint">{{ m.hint }}</span>
          <ProgressBar v-if="m.progress !== undefined" class="mt-1.5" :value="m.progress" :tone="m.tone ?? 'accent'" :label="`${m.label} progress`" />
        </dd>
      </div>
    </dl>

    <!-- Tablet & desktop: five cards (unchanged layout) -->
    <div class="hidden gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      <StatCard
        v-for="m in metrics"
        :key="m.key"
        :label="m.label"
        :value="m.value"
        :suffix="m.suffix"
        :hint="m.hint"
        :icon="m.icon"
        :progress="m.progress"
        :tone="m.tone"
        :value-class="m.valueClass"
      />
    </div>
  </section>
</template>
