<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { NUTRITION_LIMITS, usePreferencesStore } from '@/stores/preferences'

/** Quick edit of the daily protein target and the optional calorie target. */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const preferences = usePreferencesStore()
const form = reactive<{ calories: number | ''; protein: number; water: number }>({ calories: '', protein: 120, water: 3000 })
const error = ref<string | null>(null)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    form.calories = preferences.goals.calorieTarget ?? ''
    form.protein = preferences.goals.proteinTargetG
    form.water = preferences.goals.waterTargetMl
    error.value = null
  },
  { immediate: true },
)

function save(): void {
  const result = preferences.setGoals({
    ...preferences.goals,
    proteinTargetG: Number(form.protein),
    calorieTarget: form.calories === '' ? null : Number(form.calories),
    waterTargetMl: Number(form.water),
  })
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" title="Daily nutrition targets" description="Protein drives the diet progress bars. Calories are optional until you know your maintenance." @close="emit('close')">
    <form id="nutrition-targets" class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="save">
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Protein (g)</span>
        <input v-model.number="form.protein" type="number" inputmode="numeric" class="field-input" :min="NUTRITION_LIMITS.protein.min" :max="NUTRITION_LIMITS.protein.max" step="5" required />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Calories (kcal, optional)</span>
        <input v-model="form.calories" type="number" inputmode="numeric" class="field-input" :min="NUTRITION_LIMITS.calories.min" :max="NUTRITION_LIMITS.calories.max" step="50" placeholder="Not set" />
      </label>
      <label class="block sm:col-span-2">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Water (ml)</span>
        <input v-model.number="form.water" type="number" inputmode="numeric" class="field-input" :min="NUTRITION_LIMITS.waterMl.min" :max="NUTRITION_LIMITS.waterMl.max" step="250" required />
      </label>
      <p class="text-xs text-ink-faint sm:col-span-2">Starting point for lean gain: about 110–120 g protein per day. Leave calories empty until your maintenance is established.</p>
      <p v-if="error" class="text-sm text-red-300 sm:col-span-2" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" form="nutrition-targets">Save targets</AppButton>
    </template>
  </BaseDialog>
</template>
