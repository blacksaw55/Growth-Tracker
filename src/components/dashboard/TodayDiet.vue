<script setup lang="ts">
import { SlidersHorizontal } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useDashboardStore } from '@/stores/dashboard'
import { percent } from '@/utils/progress'
import MealCard from './MealCard.vue'
import NutritionTargetsDialog from './NutritionTargetsDialog.vue'

const store = useDashboardStore()
const { meals, mealProgress, nutrition } = storeToRefs(store)
const editingTargets = ref(false)

const fmt = (n: number) => n.toLocaleString('en-IN')

const macros = computed(() => [
  {
    label: 'Calories',
    consumed: nutrition.value.caloriesConsumed,
    target: nutrition.value.calorieTarget,
    planned: nutrition.value.caloriesPlanned,
    unit: 'kcal',
  },
  {
    label: 'Protein',
    consumed: nutrition.value.proteinConsumed,
    target: nutrition.value.proteinTarget,
    planned: nutrition.value.proteinPlanned,
    unit: 'g',
  },
])
</script>

<template>
  <BaseCard
    title="Today’s diet"
    :description="`${mealProgress.completed} of ${mealProgress.total} meals eaten · default vegetarian plan, eggs optional`"
  >
    <template #actions>
      <AppButton size="sm" variant="ghost" @click="editingTargets = true">
        <SlidersHorizontal />
        Targets
      </AppButton>
    </template>

    <div class="mb-5 grid gap-4 sm:grid-cols-2">
      <div v-for="macro in macros" :key="macro.label">
        <div class="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
          <span class="text-ink-muted">{{ macro.label }}</span>
          <span class="tabular-nums text-ink-faint">
            <span class="text-ink">{{ fmt(macro.consumed) }}</span>
            / {{ fmt(macro.target) }} {{ macro.unit }} target
          </span>
        </div>
        <ProgressBar :value="percent(macro.consumed, macro.target)" :label="`${macro.label} eaten vs. target`" tone="success" />
        <p class="mt-1 text-[11px] text-ink-faint">Today’s plan provides {{ fmt(macro.planned) }} {{ macro.unit }}</p>
      </div>
    </div>

    <ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <li v-for="meal in meals" :key="meal.id" class="min-w-0">
        <MealCard :meal="meal" class="h-full" @toggle="store.setMealCompleted(meal.id, $event)" />
      </li>
    </ul>

    <NutritionTargetsDialog :open="editingTargets" @close="editingTargets = false" />
  </BaseCard>
</template>
