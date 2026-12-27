<script setup lang="ts">
import type { Component } from 'vue'
import ProgressBar from './ProgressBar.vue'

withDefaults(
  defineProps<{
    label: string
    value: string
    suffix?: string
    hint: string
    icon: Component
    /** 0–100. Omit to hide the bar. */
    progress?: number
    tone?: 'accent' | 'success'
    /** Extra classes for the value, e.g. a status colour. */
    valueClass?: string
  }>(),
  { tone: 'accent', progress: undefined, suffix: undefined, valueClass: undefined },
)
</script>

<template>
  <article
    class="group flex flex-col rounded-xl border border-line bg-surface p-4 transition-colors duration-200 hover:border-line-strong hover:bg-surface-2/60 sm:p-5"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-xs font-medium text-ink-muted">{{ label }}</h2>
      <span
        class="flex size-7 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-faint transition-colors group-hover:text-ink-muted"
      >
        <component :is="icon" class="size-3.5" aria-hidden="true" />
      </span>
    </div>

    <p class="mt-3 flex flex-wrap items-baseline gap-x-1.5">
      <span class="text-2xl font-semibold tracking-tight tabular-nums" :class="valueClass ?? 'text-ink'">{{ value }}</span>
      <span v-if="suffix" class="text-sm text-ink-faint">{{ suffix }}</span>
    </p>
    <p class="mt-1 text-xs text-ink-faint">{{ hint }}</p>

    <div v-if="progress !== undefined" class="mt-auto pt-4">
      <ProgressBar :value="progress" :label="`${label} progress`" :tone="tone" />
    </div>
  </article>
</template>
