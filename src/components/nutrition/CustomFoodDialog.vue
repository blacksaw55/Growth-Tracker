<script setup lang="ts">
import { reactive, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { useNutritionStore } from '@/stores/nutrition'
import type { FoodItem, FoodState, FoodUnit } from '@/types/nutrition'

/** Add or edit your own food, with values from its label or a reference you trust. */
const props = defineProps<{ open: boolean; food: FoodItem | null }>()
const emit = defineEmits<{ close: [] }>()
const nutrition = useNutritionStore()
const formId = useId()

const form = reactive({ name: '', unit: 'g' as FoodUnit, state: 'ready' as FoodState, kcal: '' as number | '', proteinG: '' as number | '', pieceLabel: '' })
const error = ref<string | null>(null)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const f = props.food
    Object.assign(form, {
      name: f?.name ?? '',
      unit: f?.unit ?? 'g',
      state: f?.state ?? 'ready',
      kcal: f?.kcal ?? '',
      proteinG: f?.proteinG ?? '',
      pieceLabel: f?.pieceLabel ?? '',
    })
    error.value = null
  },
  { immediate: true },
)

function save(): void {
  const input = {
    name: form.name,
    unit: form.unit,
    state: form.state,
    kcal: form.kcal === '' ? null : Number(form.kcal),
    proteinG: form.proteinG === '' ? null : Number(form.proteinG),
    pieceLabel: form.pieceLabel,
  }
  const result = props.food ? nutrition.updateCustomFood(props.food.id, input) : nutrition.addCustomFood(input)
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" :title="food ? 'Edit food' : 'Add a food'" description="Use values from the pack label or a reference you trust. Leave a value empty if you don’t know it." @close="emit('close')">
    <form :id="formId" class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="save">
      <label class="block sm:col-span-2">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Name</span>
        <input v-model="form.name" class="field-input" maxlength="60" placeholder="e.g. Moong dal (dry)" />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Measured in</span>
        <select v-model="form.unit" class="field-input">
          <option value="g">grams (values per 100 g)</option>
          <option value="ml">ml (values per 100 ml)</option>
          <option value="piece">pieces (values per piece)</option>
        </select>
      </label>
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Weighed</span>
        <select v-model="form.state" class="field-input">
          <option value="raw">Raw / dry</option>
          <option value="cooked">Cooked</option>
          <option value="ready">Ready to eat</option>
        </select>
      </label>
      <label v-if="form.unit === 'piece'" class="block sm:col-span-2">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">One piece is…</span>
        <input v-model="form.pieceLabel" class="field-input" maxlength="40" placeholder="e.g. 1 bowl (≈ 200 g)" />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">kcal {{ form.unit === 'piece' ? 'per piece' : `per 100 ${form.unit}` }}</span>
        <input v-model="form.kcal" type="number" inputmode="decimal" min="0" step="any" class="field-input" placeholder="unknown" />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Protein (g) {{ form.unit === 'piece' ? 'per piece' : `per 100 ${form.unit}` }}</span>
        <input v-model="form.proteinG" type="number" inputmode="decimal" min="0" step="any" class="field-input" placeholder="unknown" />
      </label>
      <p v-if="error" class="text-sm text-red-300 sm:col-span-2" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" :form="formId">Save food</AppButton>
    </template>
  </BaseDialog>
</template>
