<script setup lang="ts">
import { Save } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useNutritionStore } from '@/stores/nutrition'
import { NUTRITION_LIMITS, usePreferencesStore } from '@/stores/preferences'
import type { GoalSettings } from '@/types/preferences'

/** Body weight goal, nutrition targets and food preferences. */
const preferences = usePreferencesStore()
const { goals } = storeToRefs(preferences)
const nutrition = useNutritionStore()

type Draft = Omit<GoalSettings, 'calorieTarget'> & { calorieTarget: number | '' }
const toDraft = (g: GoalSettings): Draft => ({ ...g, excludedFoodIds: [...g.excludedFoodIds], calorieTarget: g.calorieTarget ?? '' })
const draft = ref<Draft>(toDraft(goals.value))
watch(goals, (g) => (draft.value = toDraft(g)))

const ids = { start: useId(), target: useId(), protein: useId(), kcal: useId(), water: useId() }
const message = ref<{ tone: 'success' | 'error'; text: string } | null>(null)

/** Foods you can exclude: anything you'd buy (PG food is what it is). */
const excludable = computed(() => nutrition.foods.filter((f) => !f.pgStaple && f.id !== 'water' && f.category !== 'egg'))

function toggleExcluded(id: string, on: boolean): void {
  const set = new Set(draft.value.excludedFoodIds)
  if (on) set.add(id)
  else set.delete(id)
  draft.value.excludedFoodIds = [...set]
}

function save(): void {
  const d = draft.value
  const result = preferences.setGoals({
    ...d,
    startWeightKg: Number(d.startWeightKg),
    targetWeightKg: Number(d.targetWeightKg),
    proteinTargetG: Number(d.proteinTargetG),
    calorieTarget: d.calorieTarget === '' ? null : Number(d.calorieTarget),
    waterTargetMl: Number(d.waterTargetMl),
  })
  message.value = result.ok ? { tone: 'success', text: 'Saved. Today’s untouched meals were updated; past days are unchanged.' } : { tone: 'error', text: result.error }
}
</script>

<template>
  <BaseCard title="Body & nutrition goals" description="Gradual, healthy weight gain. Targets are editable starting points.">
    <form class="space-y-5" novalidate @submit.prevent="save">
      <div class="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div>
          <label :for="ids.start" class="mb-1.5 block text-xs font-medium text-ink-muted">Starting weight (kg)</label>
          <input :id="ids.start" v-model.number="draft.startWeightKg" type="number" inputmode="decimal" step="0.1" class="field-input" />
        </div>
        <div>
          <label :for="ids.target" class="mb-1.5 block text-xs font-medium text-ink-muted">Target weight (kg)</label>
          <input :id="ids.target" v-model.number="draft.targetWeightKg" type="number" inputmode="decimal" step="0.1" class="field-input" />
        </div>
        <div>
          <label :for="ids.protein" class="mb-1.5 block text-xs font-medium text-ink-muted">Protein per day (g)</label>
          <input :id="ids.protein" v-model.number="draft.proteinTargetG" type="number" inputmode="numeric" step="5" :min="NUTRITION_LIMITS.protein.min" :max="NUTRITION_LIMITS.protein.max" class="field-input" />
        </div>
        <div>
          <label :for="ids.kcal" class="mb-1.5 block text-xs font-medium text-ink-muted">Calories per day (optional)</label>
          <input :id="ids.kcal" v-model="draft.calorieTarget" type="number" inputmode="numeric" step="50" class="field-input" placeholder="Not set" />
        </div>
        <div>
          <label :for="ids.water" class="mb-1.5 block text-xs font-medium text-ink-muted">Water per day (ml)</label>
          <input :id="ids.water" v-model.number="draft.waterTargetMl" type="number" inputmode="numeric" step="250" :min="NUTRITION_LIMITS.waterMl.min" :max="NUTRITION_LIMITS.waterMl.max" class="field-input" />
        </div>
      </div>
      <p class="-mt-2 text-[11px] text-ink-faint">Leave calories empty until your height, age and maintenance calories are known.</p>

      <fieldset class="space-y-2">
        <legend class="mb-1 text-xs font-medium text-ink-muted">Diet</legend>
        <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2.5">
          <input v-model="draft.eggsEnabled" type="checkbox" class="mt-0.5 size-4 accent-[var(--color-accent)]" />
          <span class="text-sm text-ink">
            I eat eggs
            <span class="block text-xs text-ink-faint">Off = fully vegetarian. On = egg breakfasts become available in the meal plan.</span>
          </span>
        </label>
        <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2.5">
          <input v-model="draft.groceryIncludeOptional" type="checkbox" class="mt-0.5 size-4 accent-[var(--color-accent)]" />
          <span class="text-sm text-ink">
            Include optional snacks in the grocery list
            <span class="block text-xs text-ink-faint">Morning snack, 9:45 PM snack and pre-workout dates.</span>
          </span>
        </label>
        <p class="text-[11px] text-ink-faint">No protein powder is used in any default meal. Meat is never assumed.</p>
      </fieldset>

      <fieldset>
        <legend class="mb-2 text-xs font-medium text-ink-muted">Foods to avoid (meals with them are swapped for another option)</legend>
        <div class="flex flex-wrap gap-2">
          <label
            v-for="food in excludable"
            :key="food.id"
            class="inline-flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors"
            :class="draft.excludedFoodIds.includes(food.id) ? 'border-red-500/40 bg-red-500/10 text-red-200' : 'border-line bg-surface-2/40 text-ink-muted hover:border-line-strong'"
          >
            <input
              type="checkbox"
              class="sr-only"
              :checked="draft.excludedFoodIds.includes(food.id)"
              @change="toggleExcluded(food.id, ($event.target as HTMLInputElement).checked)"
            />
            {{ food.name }}
          </label>
        </div>
      </fieldset>

      <div class="flex flex-wrap items-center justify-end gap-3">
        <p v-if="message" class="mr-auto text-xs" :class="message.tone === 'success' ? 'text-success' : 'text-red-300'" :role="message.tone === 'error' ? 'alert' : 'status'">
          {{ message.text }}
        </p>
        <AppButton type="submit" variant="primary"><Save /> Save goals</AppButton>
      </div>
    </form>
  </BaseCard>
</template>
