<script setup lang="ts">
import type { Component } from 'vue'
import { Apple, Coffee, Cookie, Milk, Salad, Soup } from '@lucide/vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import type { Meal, MealType } from '@/types/dashboard'
import { formatTime } from '@/utils/date'

defineProps<{ meal: Meal }>()
const emit = defineEmits<{ toggle: [completed: boolean] }>()

const MEAL_ICON: Record<MealType, Component> = {
  pre_workout: Apple,
  breakfast: Coffee,
  lunch: Salad,
  evening_snack: Cookie,
  dinner: Soup,
  before_bed: Milk,
}
</script>

<template>
  <CheckboxControl
    :model-value="meal.completed"
    :label="`${meal.label} eaten`"
    placement="end"
    class="flex items-start gap-3 rounded-lg border p-4 transition-colors duration-200"
    :class="
      meal.completed
        ? 'border-success/25 bg-success/[0.04]'
        : 'border-line bg-surface-2/40 hover:border-line-strong hover:bg-surface-2'
    "
    @update:model-value="emit('toggle', $event)"
  >
    <span
      class="flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors"
      :class="meal.completed ? 'border-success/30 bg-success/10 text-success' : 'border-line bg-surface-2 text-ink-faint'"
    >
      <component :is="MEAL_ICON[meal.type]" class="size-4" aria-hidden="true" />
    </span>

    <span class="min-w-0 flex-1">
      <span class="flex items-baseline justify-between gap-2">
        <span class="truncate text-sm font-medium" :class="meal.completed ? 'text-ink-muted' : 'text-ink'">
          {{ meal.label }}
        </span>
        <time class="shrink-0 text-xs tabular-nums text-ink-faint">{{ formatTime(meal.time) }}</time>
      </span>
      <span class="mt-1 block text-xs leading-relaxed text-ink-muted">{{ meal.items.join(' · ') }}</span>
      <span class="mt-2.5 flex gap-3 text-[11px] tabular-nums text-ink-faint">
        <span>{{ meal.calories }} kcal</span>
        <span>{{ meal.proteinG }} g protein</span>
      </span>
    </span>
  </CheckboxControl>
</template>
