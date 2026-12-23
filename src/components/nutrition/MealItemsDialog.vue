<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { sumItems, toLoggedFood } from '@/services/nutrition'
import { useNutritionStore, type TodayMeal } from '@/stores/nutrition'
import type { LoggedFood } from '@/types/nutrition'
import { formatKcal, formatProtein } from '@/utils/nutritionFormat'
import type { FoodRow } from '@/types/nutrition'
import FoodRowsEditor from './FoodRowsEditor.vue'

/** Record what you actually ate for a meal: change amounts, swap or add foods. */
const props = defineProps<{ open: boolean; meal: TodayMeal | null }>()
const emit = defineEmits<{ close: [] }>()

const nutrition = useNutritionStore()
const rows = ref<FoodRow[]>([])
const error = ref<string | null>(null)
const formId = useId()

watch(
  () => [props.open, props.meal?.slotId] as const,
  ([open]) => {
    if (!open || !props.meal) return
    rows.value = props.meal.items.map((item: LoggedFood) => ({ key: item.id, id: item.id, foodId: item.foodId, quantity: item.quantity, optional: item.optional }))
    error.value = null
  },
  { immediate: true },
)

const totals = computed(() =>
  sumItems(
    rows.value.flatMap((r) => {
      const food = nutrition.foodById.get(r.foodId)
      return food && r.quantity > 0 ? [toLoggedFood(food, Number(r.quantity), r.key)] : []
    }),
  ),
)

function save(): void {
  if (!props.meal) return
  const result = nutrition.setMealItems(
    props.meal.slotId,
    rows.value.map((r) => ({ id: r.id, foodId: r.foodId, quantity: Number(r.quantity) })),
  )
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" :title="meal ? `What you ate · ${meal.label}` : 'Edit meal'" description="Amounts are what you actually ate. Optional items listed here count as eaten — remove any you skipped." @close="emit('close')">
    <form :id="formId" novalidate @submit.prevent="save">
      <FoodRowsEditor v-model="rows" />
      <p class="mt-4 text-sm text-ink-muted">
        This meal: <span class="text-ink">{{ formatKcal(totals) }} · {{ formatProtein(totals.proteinG) }} protein</span>
        <span v-if="totals.unknownItems" class="text-ink-faint"> + {{ totals.unknownItems }} not estimated</span>
      </p>
      <p v-if="error" class="mt-2 text-sm text-red-300" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" :form="formId">Save amounts</AppButton>
    </template>
  </BaseDialog>
</template>
