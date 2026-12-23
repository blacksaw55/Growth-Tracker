<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useNutritionStore } from '@/stores/nutrition'
import type { MealSlotId } from '@/types/nutrition'

/** When each meal is scheduled. Also moves it in "Today's schedule". */
const nutrition = useNutritionStore()
const { slots } = storeToRefs(nutrition)
const error = ref<string | null>(null)

function setTime(id: MealSlotId, value: string): void {
  const result = nutrition.setSlotTime(id, value)
  error.value = result.ok ? null : result.error
}

const DAYS_LABEL = { workout: 'gym days', 'non-workout': 'non-gym days', all: 'every day' } as const
</script>

<template>
  <BaseCard title="Meal timings" description="Saved as you change them. Meals you already ticked today keep their time.">
    <ul class="grid gap-2 sm:grid-cols-2">
      <li v-for="slot in slots" :key="slot.id" class="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2">
        <span class="min-w-0 text-sm text-ink">
          {{ slot.label }}
          <span class="block text-[11px] text-ink-faint">{{ DAYS_LABEL[slot.days] }}{{ slot.optional ? ' · optional' : '' }}{{ slot.pg ? ' · PG' : '' }}</span>
        </span>
        <input
          type="time"
          :value="slot.time"
          class="field-input w-32"
          :aria-label="`${slot.label} time`"
          @change="setTime(slot.id, ($event.target as HTMLInputElement).value)"
        />
      </li>
    </ul>
    <p v-if="error" class="mt-2 text-sm text-red-300" role="alert">{{ error }}</p>
  </BaseCard>
</template>
