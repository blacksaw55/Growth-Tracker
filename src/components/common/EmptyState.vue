<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon: Component
  title: string
  description?: string
}>()
</script>

<template>
  <div class="flex flex-col items-center rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
    <span class="flex size-10 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink-faint">
      <component :is="icon" class="size-5" aria-hidden="true" />
    </span>
    <p class="mt-3 text-sm font-medium text-ink">{{ title }}</p>
    <p v-if="description" class="mt-1 max-w-sm text-sm text-ink-muted">{{ description }}</p>
    <div v-if="$slots.default" class="mt-4 flex flex-wrap justify-center gap-2">
      <slot />
    </div>
  </div>
</template>
