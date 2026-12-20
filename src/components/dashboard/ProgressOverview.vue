<script setup lang="ts">
import type { Component } from 'vue'
import { BookOpen, Dumbbell, Scale, Target } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import StatCard from '@/components/common/StatCard.vue'
import { useDashboardStore } from '@/stores/dashboard'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import { WEEKDAYS_MONDAY_FIRST, weekdayName } from '@/utils/date'
import { percent } from '@/utils/progress'

interface OverviewCard {
  id: string
  label: string
  value: string
  suffix: string
  hint: string
  icon: Component
  progress: number
}

const { challenge, challengeProgress, profile, weeklySummary, weightProgress } = storeToRefs(useDashboardStore())
const { overallProgress, completedThisWeek } = storeToRefs(useLearningStore())
const { workoutDays } = storeToRefs(usePreferencesStore())

const gymPlan = computed(() =>
  WEEKDAYS_MONDAY_FIRST.filter((d) => workoutDays.value.includes(d))
    .map((d) => weekdayName(d, true))
    .join(', '),
)

const cards = computed<OverviewCard[]>(() => {
  const week = weeklySummary.value
  const kgToGo = weightProgress.value.remainingKg

  return [
    {
      id: 'challenge',
      label: 'Challenge progress',
      value: `Day ${challenge.value.currentDay}`,
      suffix: `/ ${challenge.value.totalDays}`,
      hint: `${challengeProgress.value.daysRemaining} days remaining`,
      icon: Target,
      progress: challengeProgress.value.percent,
    },
    {
      id: 'learning',
      label: 'Learning',
      value: `${overallProgress.value.completed}`,
      suffix: `/ ${overallProgress.value.total} topics`,
      hint: `${completedThisWeek.value} completed this week`,
      icon: BookOpen,
      progress: overallProgress.value.percent,
    },
    {
      id: 'fitness',
      label: 'Fitness',
      value: `${week.workouts}`,
      suffix: `/ ${week.workoutsPlanned} workouts`,
      hint: `This week · plan: ${gymPlan.value}`,
      icon: Dumbbell,
      progress: percent(week.workouts, week.workoutsPlanned),
    },
    {
      id: 'weight',
      label: 'Current weight',
      value: `${profile.value.currentWeightKg} kg`,
      suffix: `/ target ${profile.value.targetWeightKg} kg`,
      hint: kgToGo > 0 ? `Starting baseline · ${kgToGo.toFixed(1)} kg to go` : 'Target reached',
      icon: Scale,
      progress: weightProgress.value.percent,
    },
  ]
})
</script>

<template>
  <section aria-label="Progress overview" class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
    <StatCard
      v-for="card in cards"
      :key="card.id"
      :label="card.label"
      :value="card.value"
      :suffix="card.suffix"
      :hint="card.hint"
      :icon="card.icon"
      :progress="card.progress"
    />
  </section>
</template>
