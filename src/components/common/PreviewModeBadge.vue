<script setup lang="ts">
import { useDashboardStore } from '@/stores/dashboard'

/** Subtle indicator shown until Supabase sign-in exists: data lives in this browser only. */
const { isPreviewMode } = useDashboardStore()
</script>

<template>
  <span
    v-if="isPreviewMode"
    class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-ink-faint"
    title="Preview mode: there is no sign-in yet, so your data is saved in this browser only."
  >
    <span class="size-1.5 rounded-full bg-warning/80" aria-hidden="true" />
    Preview mode
    <span class="sr-only">— data is saved in this browser only</span>
  </span>
</template>
