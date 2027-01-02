<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import { todayISO } from '@/composables/useNow'
import { sumItems } from '@/services/nutrition'
import { useFitnessStore } from '@/stores/fitness'
import { useNutritionStore } from '@/stores/nutrition'
import type { MealSlot } from '@/types/nutrition'
import { WEEKDAYS_MONDAY_FIRST, weekdayName, weekdayOf } from '@/utils/date'
import { formatTime } from '@/utils/date'

/** The 7-day rotation: pick an option for each meal of each weekday. */
const nutrition = useNutritionStore()
const fitness = useFitnessStore()
const { slots, weeklyPlan } = storeToRefs(nutrition)

const weekday = ref(weekdayOf(todayISO.value))
const isGymDay = computed(() => fitness.schedule.find((d) => d.weekday === weekday.value)?.kind === 'workout')
const daySlots = computed(() => slots.value.filter((s) => s.days === 'all' || (s.days === 'workout') === isGymDay.value))
const dayKind = computed(() => {
  if (!isGymDay.value) return 'non-gym day (optional morning snack)'
  const preWorkout = slots.value.find((s) => s.id === 'pre_workout')
  return preWorkout ? `gym day (pre-workout at ${formatTime(preWorkout.time)})` : 'gym day'
})
const error = ref<string | null>(null)

function selected(slot: MealSlot): string {
  const options = nutrition.allowedOptions(slot.id)
  const planned = weeklyPlan.value[String(weekday.value)]?.[slot.id]
  return options.some((o) => o.id === planned) ? (planned as string) : (options[0]?.id ?? '')
}

function estimate(templateId: string): string {
  const template = nutrition.templates.find((t) => t.id === templateId)
  if (!template) return ''
  const totals = sumItems(nutrition.portionsToLogged(template.items), false)
  return `≈ ${totals.kcal} kcal · ${Math.round(totals.proteinG)} g protein${totals.unknownItems ? ' + PG items' : ''}`
}

function choose(slot: MealSlot, templateId: string): void {
  const result = nutrition.setWeeklyPlan(weekday.value, slot.id, templateId)
  error.value = result.ok ? null : result.error
}
</script>

<template>
  <div class="space-y-3">
    <div class="grid grid-cols-7 gap-1 rounded-lg border border-line bg-surface-2/40 p-1" role="tablist" aria-label="Weekday">
      <button
        v-for="d in WEEKDAYS_MONDAY_FIRST"
        :key="d"
        type="button"
        role="tab"
        :aria-selected="weekday === d"
        class="h-9 rounded-md text-xs font-medium transition-colors sm:text-sm"
        :class="weekday === d ? 'bg-surface-3 text-ink' : 'text-ink-muted hover:text-ink'"
        @click="weekday = d"
      >
        {{ weekdayName(d, true) }}
      </button>
    </div>
    <p class="text-xs text-ink-faint">
      {{ weekdayName(weekday) }} is a {{ dayKind }}.
      Changes apply from today for meals you haven’t ticked; past days keep their meals.
    </p>
    <ul class="divide-y divide-line rounded-lg border border-line">
      <li v-for="slot in daySlots" :key="slot.id" class="grid gap-1.5 px-3 py-2.5 sm:grid-cols-[10rem_1fr] sm:items-center">
        <span class="text-sm text-ink">
          {{ slot.label }}
          <span class="block text-xs text-ink-faint">{{ formatTime(slot.time) }}{{ slot.optional ? ' · optional' : '' }}{{ slot.pg ? ' · PG' : '' }}</span>
        </span>
        <span>
          <select :value="selected(slot)" class="field-input" :aria-label="`${weekdayName(weekday)} ${slot.label}`" @change="choose(slot, ($event.target as HTMLSelectElement).value)">
            <option v-for="option in nutrition.allowedOptions(slot.id)" :key="option.id" :value="option.id">{{ option.name }}</option>
          </select>
          <span class="mt-1 block text-[11px] text-ink-faint">{{ estimate(selected(slot)) }}</span>
        </span>
      </li>
    </ul>
    <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
  </div>
</template>
