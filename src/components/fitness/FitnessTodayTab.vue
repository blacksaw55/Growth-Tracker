<script setup lang="ts">
import { storeToRefs } from 'pinia'
import BaseCard from '@/components/common/BaseCard.vue'
import TodayMeals from '@/components/nutrition/TodayMeals.vue'
import WaterTracker from '@/components/nutrition/WaterTracker.vue'
import WeightEntryForm from '@/components/weight/WeightEntryForm.vue'
import { useWeightStore } from '@/stores/weight'
import { formatShortDate, parseISODate } from '@/utils/date'
import TodayWorkoutCard from './TodayWorkoutCard.vue'

/** Today first: the workout and the meals side by side on wide screens, stacked on phones. */
const { todayEntry, latest } = storeToRefs(useWeightStore())
</script>

<template>
  <div class="space-y-4 lg:space-y-6">
    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6">
      <TodayWorkoutCard />
      <TodayMeals />
    </div>
    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6">
    <BaseCard title="Water"><WaterTracker /></BaseCard>
    <BaseCard
      title="Morning weigh-in"
      :description="todayEntry ? `Logged today: ${todayEntry.weightKg.toFixed(1)} kg` : latest ? `Last: ${latest.weightKg.toFixed(1)} kg on ${formatShortDate(parseISODate(latest.date))}` : 'No weigh-ins yet'"
    >
      <WeightEntryForm />
    </BaseCard>
    </div>
  </div>
</template>
