<script setup lang="ts">
import { Plus, Utensils, X } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { useNutritionStore, type TodayMeal } from '@/stores/nutrition'
import { formatTime } from '@/utils/date'
import { formatAmount, formatItemNutrients } from '@/utils/nutritionFormat'
import AddFoodDialog from './AddFoodDialog.vue'
import MealItemsDialog from './MealItemsDialog.vue'
import MealRow from './MealRow.vue'
import NutritionTotals from './NutritionTotals.vue'

/** Today's meals with planned vs eaten nutrition. */
const nutrition = useNutritionStore()
const { todayMeals, todaySummary, goal, today } = storeToRefs(nutrition)

const dayDescription = computed(() => {
  if (!today.value?.isWorkoutDay) return 'Non-gym day · optional morning snack'
  const preWorkout = todayMeals.value.find((m) => m.slotId === 'pre_workout')
  return preWorkout ? `Gym day · pre-workout at ${formatTime(preWorkout.time)}` : 'Gym day'
})

const editingSlot = ref<string | null>(null)
const editing = computed<TodayMeal | null>(() => todayMeals.value.find((m) => m.slotId === editingSlot.value) ?? null)
const addingFood = ref(false)
</script>

<template>
  <BaseCard
    title="Today’s meals"
    :description="dayDescription"
  >
    <template #actions>
      <AppButton size="sm" variant="ghost" @click="addingFood = true"><Plus /> Extra food</AppButton>
    </template>

    <template v-if="todaySummary">
      <NutritionTotals :summary="todaySummary" :goal="goal" class="mb-4" />
      <ul class="space-y-2">
        <MealRow v-for="meal in todayMeals" :key="meal.slotId" :meal="meal" @edit="editingSlot = meal.slotId" />
      </ul>
      <div v-if="today && today.extras.length" class="mt-4">
        <p class="mb-1.5 text-xs font-medium text-ink-muted">Extra food</p>
        <ul class="divide-y divide-line rounded-lg border border-line">
          <li v-for="item in today.extras" :key="item.id" class="flex items-center gap-2 px-3 py-2 text-sm">
            <span class="min-w-0 flex-1 truncate text-ink-muted">{{ item.name }} <span class="text-ink-faint">· {{ formatAmount(item) }}</span></span>
            <span class="text-xs tabular-nums text-ink-faint">{{ formatItemNutrients(item) }}</span>
            <button type="button" class="rounded-md p-1.5 text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Remove ${item.name}`" @click="nutrition.removeExtra(item.id)">
              <X class="size-4" />
            </button>
          </li>
        </ul>
      </div>
    </template>
    <EmptyState v-else :icon="Utensils" title="No meal plan for today yet" description="Your meal plan loads with the page. If this stays empty, check the weekly meal plan." />

    <MealItemsDialog :open="editing !== null" :meal="editing" @close="editingSlot = null" />
    <AddFoodDialog :open="addingFood" @close="addingFood = false" />
  </BaseCard>
</template>
