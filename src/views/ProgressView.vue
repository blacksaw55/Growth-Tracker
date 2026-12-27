<script setup lang="ts">
import { CalendarCheck, CalendarDays, Flame, Trophy } from '@lucide/vue'
import { computed, ref, useId, watch } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import ConsistencyCalendar from '@/components/progress/ConsistencyCalendar.vue'
import FitnessSection from '@/components/progress/FitnessSection.vue'
import { comparison, shortDate } from '@/components/progress/format'
import LearningSection from '@/components/progress/LearningSection.vue'
import MetricTable from '@/components/progress/MetricTable.vue'
import NutritionSection from '@/components/progress/NutritionSection.vue'
import PeriodReports from '@/components/progress/PeriodReports.vue'
import WeightSection from '@/components/progress/WeightSection.vue'
import { useAnalytics } from '@/composables/useAnalytics'
import { bestWeek, challengeRange, resolveRange, STREAK_PERCENT, streaks, summarizePeriod, weeklyBuckets, type RangePreset } from '@/services/analytics'
import { usePreferencesStore } from '@/stores/preferences'

const { source, days, pbEvents } = useAnalytics()
const preferences = usePreferencesStore()

const presets: { id: RangePreset; label: string }[] = [
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'previousMonth', label: 'Last month' },
  { id: 'challenge', label: 'Entire challenge' },
  { id: 'custom', label: 'Custom dates' },
]
const preset = ref<RangePreset>('last30')
const from = ref(source.value.challenge.startDate)
const to = ref(source.value.today)
// Keep the custom dates in order.
watch(from, (v) => { if (v && v > to.value) to.value = v })
watch(to, (v) => { if (v && v < from.value) from.value = v })
const fromId = useId()
const toId = useId()

const range = computed(() => resolveRange(preset.value, source.value, from.value && to.value ? { from: from.value, to: to.value } : undefined))
const inRange = computed(() => (range.value.counted ? days.value.filter((d) => d.date >= range.value.from && d.date <= range.value.to) : []))
const now = computed(() => summarizePeriod(source.value, days.value, range.value, pbEvents.value))
const before = computed(() => (range.value.previous ? summarizePeriod(source.value, days.value, range.value.previous, pbEvents.value) : null))
const rangeNote = computed(() => {
  const r = range.value
  if (!r.counted) return r.from > source.value.today ? 'These dates are still ahead.' : 'These dates are before your challenge started.'
  const parts = [`${shortDate(r.counted.from)} – ${shortDate(r.counted.to)}, ${r.countedDays} day${r.countedDays === 1 ? '' : 's'}`]
  if (r.inProgress) parts.push('still in progress — today counts only for what you’ve already done')
  if (r.startsBeforeChallenge) parts.push('days before your challenge started are left out')
  return `${parts.join('; ')}.`
})

const overall = computed(() => summarizePeriod(source.value, days.value, challengeRange(source.value), pbEvents.value))
const streak = computed(() => streaks(days.value))
const best = computed(() => bestWeek(weeklyBuckets(source.value, days.value)))
const challenge = computed(() => preferences.challenge)
const elapsed = computed(() => preferences.challengeProgress)
/** Whole days behind you; today is still running. */
const completedDays = computed(() => (challenge.value.phase === 'finished' ? challenge.value.totalDays : Math.max(0, challenge.value.elapsedDays - 1)))
</script>

<template>
  <div class="space-y-6 lg:space-y-8">
    <PageHeader title="Progress" :description="`${shortDate(challenge.startDate)} – ${shortDate(challenge.endDate)}, worked out from what you recorded.`" />

    <section aria-label="Challenge overview" class="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      <StatCard label="Time elapsed" :value="challenge.phase === 'not-started' ? 'Not started' : `Day ${challenge.currentDay}`" :suffix="`of ${challenge.totalDays}`" :hint="`${completedDays} days completed, ${elapsed.daysRemaining} remaining. This is time, not results.`" :icon="CalendarDays" :progress="elapsed.percent" />
      <StatCard label="Routine completed" :value="overall.routinePercent === null ? '—' : `${overall.routinePercent}%`" :hint="`Average over ${overall.recordedDays} recorded days`" :icon="CalendarCheck" :progress="overall.routinePercent ?? 0" tone="success" />
      <StatCard label="Consistency streak" :value="String(streak.current)" suffix="days" :hint="`Longest ${streak.longest}. A day counts from ${STREAK_PERCENT}% of its routine; today never breaks it.`" :icon="Flame" />
      <StatCard label="Best week" :value="best ? `${best.summary.routinePercent}%` : '—'" :hint="best ? `Week of ${shortDate(best.from)}` : 'Needs a week with 3 recorded days'" :icon="Trophy" />
    </section>

    <ConsistencyCalendar :source="source" :days="days" />

    <PeriodReports :source="source" :days="days" />

    <BaseCard title="Look closer" description="Choose the days for everything below.">
      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Date range">
        <button
          v-for="p in presets" :key="p.id" type="button" :aria-pressed="preset === p.id" class="min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors"
          :class="preset === p.id ? 'border-accent/50 bg-accent/15 text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'" @click="preset = p.id"
        >{{ p.label }}</button>
      </div>
      <div v-if="preset === 'custom'" class="mt-3 grid max-w-md grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <div><label :for="fromId" class="mb-1 block text-xs text-ink-muted">From</label><input :id="fromId" v-model="from" type="date" class="field-input" :min="source.challenge.startDate" :max="source.today" /></div>
        <div><label :for="toId" class="mb-1 block text-xs text-ink-muted">To</label><input :id="toId" v-model="to" type="date" class="field-input" :min="source.challenge.startDate" :max="source.today" /></div>
      </div>
      <p class="mt-3 text-xs text-ink-muted" role="status">{{ rangeNote }}</p>
      <MetricTable v-if="range.counted" class="mt-4" caption="This period compared with the one before" now-label="This period" :before-label="before ? 'Before' : null" :metrics="comparison(now, before)" />
      <p v-if="range.counted && range.previous" class="mt-2 text-[11px] text-ink-faint">Before = {{ shortDate(range.previous.from) }} – {{ shortDate(range.previous.to) }}, from the start of the challenge.</p>
    </BaseCard>

    <template v-if="range.counted">
      <LearningSection :source="source" :days="inRange" :all="days" :now="now" :before="before" />
      <FitnessSection :source="source" :all="days" :now="now" :before="before" />
      <NutritionSection :days="inRange" :now="now" :before="before" />
      <WeightSection :source="source" :range="range.counted" />
    </template>
  </div>
</template>
