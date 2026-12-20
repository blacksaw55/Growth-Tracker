<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'neutral' | 'accent' | 'success' | 'warning' }>(), { tone: 'neutral' })

const toneClass = {
  neutral: 'border-line-strong bg-surface-2 text-ink-muted',
  accent: 'border-accent/25 bg-accent/10 text-accent',
  success: 'border-success/25 bg-success/10 text-success',
  warning: 'border-warning/25 bg-warning/10 text-warning',
} as const
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium [&>svg]:size-3.5"
    :class="toneClass[tone]"
  >
    <slot />
  </span>
</template>
