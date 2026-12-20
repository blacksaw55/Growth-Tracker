<script setup lang="ts">
import { computed } from 'vue'
import { clamp } from '@/utils/progress'

const props = withDefaults(
  defineProps<{
    /** 0–100 */
    value: number
    label: string
    tone?: 'accent' | 'success' | 'neutral'
    size?: 'sm' | 'md'
  }>(),
  { tone: 'accent', size: 'sm' },
)

const width = computed(() => {
  const v = clamp(props.value, 0, 100)
  // Keep a sliver visible for tiny non-zero values (e.g. Day 1 of 120).
  return v > 0 ? `max(${v}%, 4px)` : '0%'
})

const toneClass = {
  accent: 'bg-accent',
  success: 'bg-success',
  neutral: 'bg-ink-muted',
} as const
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    :aria-valuenow="Math.round(clamp(value, 0, 100))"
    aria-valuemin="0"
    aria-valuemax="100"
    class="w-full overflow-hidden rounded-full bg-white/[0.07]"
    :class="size === 'sm' ? 'h-1.5' : 'h-2'"
  >
    <div class="h-full rounded-full transition-[width] duration-500 ease-out" :class="toneClass[tone]" :style="{ width }" />
  </div>
</template>
