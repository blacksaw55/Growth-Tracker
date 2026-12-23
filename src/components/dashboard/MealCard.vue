<script setup lang="ts">
import type { Component } from 'vue'
import { computed } from 'vue'
import { Apple, Coffee, Cookie, Milk, Salad, Soup, Sunrise } from '@lucide/vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import { sumItems } from '@/services/nutrition'
import type { TodayMeal } from '@/stores/nutrition'
import type { MealSlotId } from '@/types/nutrition'
import { formatTime } from '@/utils/date'

/** Compact meal tile for the dashboard: tick it when eaten. Details and portions live on Fitness › Nutrition. */
const props = defineProps<{ meal: TodayMeal }>()
const emit = defineEmits<{ toggle: [completed: boolean] }>()

const MEAL_ICON: Record<MealSlotId, Component> = {
  pre_workout: Apple,
  morning_snack: Sunrise,
  breakfast: Coffee,
  lunch: Salad,
  evening_snack: Cookie,
  dinner: Soup,
  night_snack: Milk,
}

const done = computed(() => props.meal.status === 'done')
const totals = computed(() => sumItems(done.value ? props.meal.consumed : props.meal.items, done.value))
</script>

<template>
  <CheckboxControl
    :model-value="done"
    :label="`${meal.label} eaten`"
    placement="end"
    class="flex items-start gap-3 rounded-lg border p-4 transition-colors duration-200"
    :class="
      done
        ? 'border-success/25 bg-success/[0.04]'
        : meal.status === 'skipped'
          ? 'border-line bg-surface-2/20 opacity-70'
          : 'border-line bg-surface-2/40 hover:border-line-strong hover:bg-surface-2'
    "
    @update:model-value="emit('toggle', $event)"
  >
    <span
      class="flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors"
      :class="done ? 'border-success/30 bg-success/10 text-success' : 'border-line bg-surface-2 text-ink-faint'"
    >
      <component :is="MEAL_ICON[meal.slotId]" class="size-4" aria-hidden="true" />
    </span>

    <span class="min-w-0 flex-1">
      <span class="flex items-baseline justify-between gap-2">
        <span class="truncate text-sm font-medium" :class="done ? 'text-ink-muted' : 'text-ink'">
          {{ meal.label }}<span v-if="meal.optional" class="font-normal text-ink-faint"> · optional</span>
        </span>
        <time class="shrink-0 text-xs tabular-nums text-ink-faint">{{ formatTime(meal.time) }}</time>
      </span>
      <span class="mt-1 block text-xs leading-relaxed text-ink-muted">{{ meal.name }}</span>
      <span class="mt-2.5 flex flex-wrap gap-x-3 text-[11px] tabular-nums text-ink-faint">
        <span>≈ {{ totals.kcal }} kcal</span>
        <span>{{ Math.round(totals.proteinG) }} g protein</span>
        <span v-if="totals.estimatedItems">incl. your PG estimate</span>
        <span v-if="totals.unknownItems">+ PG items not estimated</span>
        <span v-if="meal.status === 'skipped'">skipped</span>
      </span>
    </span>
  </CheckboxControl>
</template>
