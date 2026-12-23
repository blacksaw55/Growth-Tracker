<script setup lang="ts">
import { ArrowRight, SlidersHorizontal, Utensils } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { buttonClass } from '@/components/common/button'
import EmptyState from '@/components/common/EmptyState.vue'
import NutritionTotals from '@/components/nutrition/NutritionTotals.vue'
import WaterTracker from '@/components/nutrition/WaterTracker.vue'
import { useNutritionStore } from '@/stores/nutrition'
import MealCard from './MealCard.vue'
import NutritionTargetsDialog from './NutritionTargetsDialog.vue'

/** Today's actual meal plan and what has been eaten, from the nutrition store. */
const nutrition = useNutritionStore()
const { todayMeals, todaySummary, goal } = storeToRefs(nutrition)
const editingTargets = ref(false)
const error = ref<string | null>(null)

function toggle(slotId: Parameters<typeof nutrition.setMealCompleted>[0], done: boolean): void {
  const result = nutrition.setMealCompleted(slotId, done)
  error.value = result.ok ? null : result.error
}
</script>

<template>
  <BaseCard title="Today’s diet" description="Vegetarian plan, eggs optional · approximate values from what you log">
    <template #actions>
      <AppButton size="sm" variant="ghost" @click="editingTargets = true"><SlidersHorizontal /> Targets</AppButton>
      <RouterLink :to="{ name: 'fitness', query: { tab: 'nutrition' } }" :class="buttonClass('secondary', 'sm')">
        Details <ArrowRight />
      </RouterLink>
    </template>

    <template v-if="todaySummary">
      <NutritionTotals :summary="todaySummary" :goal="goal" class="mb-4" />
      <WaterTracker compact class="mb-5 rounded-lg border border-line bg-surface-2/40 p-3" />
      <ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="meal in todayMeals" :key="meal.slotId" class="min-w-0">
          <MealCard :meal="meal" class="h-full" @toggle="toggle(meal.slotId, $event)" />
        </li>
      </ul>
      <p v-if="error" class="mt-2 text-sm text-red-300" role="alert">{{ error }}</p>
    </template>
    <EmptyState v-else :icon="Utensils" title="No meal plan for today" description="Open Fitness › Nutrition to set up your weekly meal plan." />

    <NutritionTargetsDialog :open="editingTargets" @close="editingTargets = false" />
  </BaseCard>
</template>
