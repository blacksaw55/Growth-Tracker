<script setup lang="ts">
import { storeToRefs } from 'pinia'
import CollapsibleSection from '@/components/common/CollapsibleSection.vue'
import { useNutritionStore } from '@/stores/nutrition'
import FoodDatabaseCard from './FoodDatabaseCard.vue'
import GroceryList from './GroceryList.vue'
import MealTemplatesCard from './MealTemplatesCard.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import NutritionNotesCard from './NutritionNotesCard.vue'
import NutritionWeekCard from './NutritionWeekCard.vue'
import PgEstimatesCard from './PgEstimatesCard.vue'
import TodayMeals from './TodayMeals.vue'
import WaterTracker from './WaterTracker.vue'
import WeeklyMealPlanEditor from './WeeklyMealPlanEditor.vue'

const { groceryList, availableFoods, notesHistory, pgEstimatesCount } = storeToRefs(useNutritionStore())
</script>

<template>
  <div class="space-y-6">
    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-3 lg:gap-6">
      <TodayMeals class="lg:col-span-2" />
      <div class="space-y-4 lg:space-y-6">
        <BaseCard title="Water"><WaterTracker /></BaseCard>
        <NutritionWeekCard />
      </div>
    </div>
    <CollapsibleSection title="Food & digestion notes" :summary="notesHistory.length ? `${notesHistory.length} day${notesHistory.length === 1 ? '' : 's'} with notes` : 'Digestion and what food was available'" storage-key="nutrition-notes">
      <NutritionNotesCard />
    </CollapsibleSection>
    <CollapsibleSection title="Grocery list" :summary="`${groceryList.filter((i) => i.purchased).length}/${groceryList.length} bought this week`" storage-key="nutrition-grocery">
      <GroceryList />
    </CollapsibleSection>
    <CollapsibleSection title="Weekly meal plan" summary="7-day rotation · vegetarian, eggs optional" storage-key="nutrition-plan">
      <WeeklyMealPlanEditor />
    </CollapsibleSection>
    <CollapsibleSection title="Meal options" summary="Foods, portions and preparation for each meal" storage-key="nutrition-options">
      <MealTemplatesCard />
    </CollapsibleSection>
    <CollapsibleSection title="PG food estimates" :summary="pgEstimatesCount ? `${pgEstimatesCount} your estimate${pgEstimatesCount === 1 ? '' : 's'}` : 'Optional · dal and sabzi not estimated'" storage-key="nutrition-pg">
      <PgEstimatesCard />
    </CollapsibleSection>
    <CollapsibleSection title="Food database" :summary="`${availableFoods.length} foods · approximate values`" storage-key="nutrition-foods">
      <FoodDatabaseCard />
    </CollapsibleSection>
  </div>
</template>
