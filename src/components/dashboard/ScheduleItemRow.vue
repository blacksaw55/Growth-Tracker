<script setup lang="ts">
import type { Component } from 'vue'
import { BookOpen, Briefcase, Dumbbell, Moon, Sunrise, Utensils } from '@lucide/vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import type { ScheduleCategory, ScheduleItem } from '@/types/dashboard'
import { formatTime } from '@/utils/date'

defineProps<{
  item: ScheduleItem
  isCurrent: boolean
  isLast: boolean
}>()

const emit = defineEmits<{ toggle: [completed: boolean] }>()

const CATEGORY_ICON: Record<ScheduleCategory, Component> = {
  routine: Sunrise,
  fitness: Dumbbell,
  nutrition: Utensils,
  work: Briefcase,
  learning: BookOpen,
  rest: Moon,
}
</script>

<template>
  <li class="relative">
    <CheckboxControl
      :model-value="item.completed"
      :label="`${item.title} at ${formatTime(item.time)}`"
      placement="end"
      class="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2"
      @update:model-value="emit('toggle', $event)"
    >
      <time class="w-[3.75rem] shrink-0 text-right text-xs tabular-nums text-ink-faint">{{ formatTime(item.time) }}</time>

      <span class="relative flex shrink-0 flex-col items-center">
        <span
          class="flex size-8 items-center justify-center rounded-lg border transition-colors"
          :class="
            item.completed
              ? 'border-success/30 bg-success/10 text-success'
              : isCurrent
                ? 'border-accent/40 bg-accent/10 text-accent'
                : 'border-line bg-surface-2 text-ink-faint'
          "
        >
          <component :is="CATEGORY_ICON[item.category]" class="size-4" aria-hidden="true" />
        </span>
        <!-- timeline rail to the next item -->
        <span v-if="!isLast" class="absolute left-1/2 top-full h-4 w-px -translate-x-1/2 bg-line" aria-hidden="true" />
      </span>

      <span class="flex min-w-0 flex-1 items-center gap-2">
        <span class="min-w-0">
          <span
            class="block truncate text-sm transition-colors"
            :class="item.completed ? 'text-ink-faint line-through decoration-ink-faint/60' : 'text-ink'"
          >
            {{ item.title }}
          </span>
          <span v-if="item.detail || item.optional" class="block truncate text-xs text-ink-faint">
            {{ item.optional ? `Optional${item.detail ? ' · ' : ''}` : '' }}{{ item.detail }}
          </span>
        </span>
        <span v-if="item.until" class="hidden shrink-0 text-xs text-ink-faint sm:inline">
          until {{ formatTime(item.until) }}
        </span>
        <span
          v-if="isCurrent && !item.completed"
          class="shrink-0 rounded bg-accent/15 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-accent"
        >
          Now
        </span>
      </span>
    </CheckboxControl>
  </li>
</template>
