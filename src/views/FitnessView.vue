<script setup lang="ts">
import { Dumbbell } from '@lucide/vue'
import ComingSoon from '@/components/common/ComingSoon.vue'
</script>

<template>
  <ComingSoon
    title="Fitness & Diet"
    description="Workouts, exercises and meals in one place."
    :icon="Dumbbell"
    :planned-features="[
      'Workout log with exercises, sets, reps and weights',
      'Weekly training split and rest days',
      'Meal plan editor with calories and protein',
      'Body-weight entries towards the 75 kg target',
    ]"
  />
</template>
