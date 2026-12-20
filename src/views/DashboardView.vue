<script setup lang="ts">
import DashboardHeader from '@/components/dashboard/DashboardHeader.vue'
import ProgressOverview from '@/components/dashboard/ProgressOverview.vue'
import TodayDiet from '@/components/dashboard/TodayDiet.vue'
import TodayLearningCard from '@/components/learning/TodayLearningCard.vue'
import TodaySchedule from '@/components/dashboard/TodaySchedule.vue'
import WeeklyOverview from '@/components/dashboard/WeeklyOverview.vue'
</script>

<template>
  <div class="space-y-6 lg:space-y-8">
    <DashboardHeader />
    <ProgressOverview />

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
      <TodaySchedule class="lg:row-span-2" />
      <TodayLearningCard class="lg:col-span-2" />
      <WeeklyOverview class="lg:col-span-2" />
    </div>

    <TodayDiet />
  </div>
</template>
