<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { useNutritionStore } from '@/stores/nutrition'
import type { FoodRow, MealSlot, MealTemplate } from '@/types/nutrition'
import FoodRowsEditor from './FoodRowsEditor.vue'

/** Create or edit a meal option (foods, portions, preparation). */
const props = defineProps<{ open: boolean; slot: MealSlot | null; template: MealTemplate | null }>()
const emit = defineEmits<{ close: [] }>()
const nutrition = useNutritionStore()

const name = ref('')
const prep = ref('')
const rows = ref<FoodRow[]>([])
const error = ref<string | null>(null)
const formId = useId()

watch(
  () => props.open,
  (open) => {
    if (!open) return
    name.value = props.template?.name ?? ''
    prep.value = props.template?.prep ?? ''
    rows.value = (props.template?.items ?? []).map((item, i) => ({ key: `row-${i}`, foodId: item.foodId, quantity: item.quantity, optional: item.optional }))
    error.value = null
  },
  { immediate: true },
)

function save(): void {
  if (!props.slot) return
  const result = nutrition.saveTemplate({
    ...(props.template ? { id: props.template.id } : {}),
    slotId: props.slot.id,
    name: name.value,
    prep: prep.value,
    items: rows.value.map((r) => ({ foodId: r.foodId, quantity: Number(r.quantity), ...(r.optional ? { optional: true } : {}) })),
  })
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" size="lg" :title="template ? `Edit ${template.name}` : `New ${slot?.label ?? 'meal'} option`" description="Portions are per meal. Weigh raw foods (oats, besan, soya) dry." @close="emit('close')">
    <form :id="formId" class="space-y-4" novalidate @submit.prevent="save">
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Name</span>
        <input v-model="name" class="field-input" maxlength="80" placeholder="e.g. Moong chilla with curd" />
      </label>
      <FoodRowsEditor v-model="rows" allow-optional />
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">How to prepare (induction + fridge, no microwave)</span>
        <textarea v-model="prep" rows="3" maxlength="500" class="field-input resize-y" />
      </label>
      <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" :form="formId">Save option</AppButton>
    </template>
  </BaseDialog>
</template>
