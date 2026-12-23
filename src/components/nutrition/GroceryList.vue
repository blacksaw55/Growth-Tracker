<script setup lang="ts">
import { RotateCcw, ShoppingBasket } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { UNIT_LABEL } from '@/data/foods'
import { useNutritionStore } from '@/stores/nutrition'
import { usePreferencesStore } from '@/stores/preferences'
import type { GroceryItem } from '@/types/nutrition'
import { addDaysISO, formatDayMonth, parseISODate } from '@/utils/date'

/** This week's shopping, from the meal plan. PG food is not included. */
const nutrition = useNutritionStore()
const { groceryList, groceryWeekStart } = storeToRefs(nutrition)
const { groceryIncludeOptional } = storeToRefs(usePreferencesStore())

const range = computed(() => `${formatDayMonth(parseISODate(groceryWeekStart.value))} – ${formatDayMonth(parseISODate(addDaysISO(groceryWeekStart.value, 6)))}`)
const bought = computed(() => groceryList.value.filter((i) => i.purchased).length)
const editing = ref<string | null>(null)
const error = ref<string | null>(null)

function setQuantity(item: GroceryItem, raw: string): void {
  const result = nutrition.setGroceryQuantity(item.foodId, raw.trim() === '' ? null : Number(raw))
  error.value = result.ok ? null : result.error
  editing.value = null
}
</script>

<template>
  <div class="space-y-3">
    <p class="text-xs text-ink-faint">
      Week of {{ range }} · {{ bought }}/{{ groceryList.length }} bought · approximate amounts, rounded up.
      {{ groceryIncludeOptional ? 'Includes optional snacks.' : 'Optional snacks left out.' }} PG roti, rice, dal and sabzi aren’t listed.
    </p>
    <EmptyState v-if="!groceryList.length" :icon="ShoppingBasket" title="Nothing to buy" description="Your meal plan only uses PG food this week." />
    <ul v-else class="divide-y divide-line rounded-lg border border-line">
      <li v-for="item in groceryList" :key="item.foodId" class="flex items-center gap-2 pr-2">
        <CheckboxControl
          :model-value="item.purchased"
          :label="`${item.name} bought`"
          class="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 py-2"
          @update:model-value="nutrition.setPurchased(item.foodId, $event)"
        >
          <span class="min-w-0 flex-1 truncate text-sm" :class="item.purchased ? 'text-ink-faint line-through' : 'text-ink'">{{ item.name }}</span>
        </CheckboxControl>
        <input
          v-if="editing === item.foodId"
          :value="item.quantity"
          type="number"
          inputmode="numeric"
          min="0"
          class="field-input h-9 w-24"
          :aria-label="`${item.name} amount in ${UNIT_LABEL[item.unit]}`"
          @change="setQuantity(item, ($event.target as HTMLInputElement).value)"
          @keydown.esc="editing = null"
        />
        <button
          v-else
          type="button"
          class="shrink-0 rounded-md px-2 py-1.5 text-xs tabular-nums hover:bg-surface-3"
          :class="item.adjusted ? 'text-accent' : 'text-ink-muted'"
          :title="item.adjusted ? `Adjusted (plan: ${item.plannedQuantity} ${UNIT_LABEL[item.unit]})` : 'Tap to adjust'"
          @click="editing = item.foodId"
        >
          {{ item.display }}
        </button>
      </li>
    </ul>
    <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
    <AppButton v-if="groceryList.length" size="sm" variant="ghost" @click="nutrition.resetGrocery()"><RotateCcw /> Reset this week</AppButton>
  </div>
</template>
