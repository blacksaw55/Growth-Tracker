<script setup lang="ts">
import { TrendingUp } from '@lucide/vue'
import ComingSoon from '@/components/common/ComingSoon.vue'
</script>

<template>
  <ComingSoon
    title="Progress"
    description="Long-term trends across the 120-day challenge."
    :icon="TrendingUp"
    :planned-features="[
      'Weight trend chart against the target',
      'Learning hours and workout streaks over time',
      'Habit consistency heatmap',
      'Weekly and monthly reviews',
    ]"
  />
</template>
