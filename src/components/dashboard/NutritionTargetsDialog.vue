<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { NUTRITION_LIMITS, usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const preferences = usePreferencesStore()
const form = reactive({ calories: 0, protein: 0 })
const error = ref<string | null>(null)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.calories = preferences.nutritionTargets.calorieTarget
    form.protein = preferences.nutritionTargets.proteinTargetG
    error.value = null
  },
  { immediate: true },
)

function save(): void {
  const result = preferences.setNutritionTargets({ calorieTarget: Number(form.calories), proteinTargetG: Number(form.protein) })
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" title="Daily nutrition targets" description="Used for the diet progress bars on the dashboard." @close="emit('close')">
    <form id="nutrition-targets" class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="save">
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Calories (kcal)</span>
        <input
          v-model.number="form.calories"
          type="number"
          inputmode="numeric"
          class="field-input"
          :min="NUTRITION_LIMITS.calories.min"
          :max="NUTRITION_LIMITS.calories.max"
          step="50"
          required
        />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Protein (g)</span>
        <input
          v-model.number="form.protein"
          type="number"
          inputmode="numeric"
          class="field-input"
          :min="NUTRITION_LIMITS.protein.min"
          :max="NUTRITION_LIMITS.protein.max"
          step="5"
          required
        />
      </label>
      <p class="text-xs text-ink-faint sm:col-span-2">Suggested starting point for lean gain: about 110–120 g protein per day.</p>
      <p v-if="error" class="text-sm text-red-300 sm:col-span-2" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" form="nutrition-targets">Save targets</AppButton>
    </template>
  </BaseDialog>
</template>
