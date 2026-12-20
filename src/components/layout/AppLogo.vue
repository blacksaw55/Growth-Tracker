<script setup lang="ts">
import { TrendingUp } from '@lucide/vue'
</script>

<template>
  <RouterLink :to="{ name: 'dashboard' }" class="flex items-center gap-2.5 rounded-md" aria-label="My Growth Tracker — dashboard">
    <span class="flex size-7 items-center justify-center rounded-lg bg-accent text-white">
      <TrendingUp class="size-4" :stroke-width="2.5" />
    </span>
    <span class="text-sm font-semibold tracking-tight text-ink">Growth Tracker</span>
  </RouterLink>
</template>
