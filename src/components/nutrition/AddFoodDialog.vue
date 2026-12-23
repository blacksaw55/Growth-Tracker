<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { useNutritionStore } from '@/stores/nutrition'
import type { FoodRow } from '@/types/nutrition'
import FoodRowsEditor from './FoodRowsEditor.vue'

/** Log food eaten outside the plan (it always counts as eaten). */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const nutrition = useNutritionStore()

const rows = ref<FoodRow[]>([])
const error = ref<string | null>(null)
const formId = useId()

watch(
  () => props.open,
  (open) => {
    if (!open) return
    rows.value = [{ key: 'first', foodId: 'banana', quantity: 1 }]
    error.value = null
  },
  { immediate: true },
)

function save(): void {
  if (!rows.value.length) {
    error.value = 'Add at least one food.'
    return
  }
  for (const row of rows.value) {
    const result = nutrition.addExtra(row.foodId, Number(row.quantity))
    if (!result.ok) {
      error.value = result.error
      return
    }
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" title="Add extra food" description="Anything you ate outside today’s plan." @close="emit('close')">
    <form :id="formId" novalidate @submit.prevent="save">
      <FoodRowsEditor v-model="rows" extra />
      <p class="mt-3 text-xs text-ink-faint">Missing a food? Add it under Nutrition › Food database.</p>
      <p v-if="error" class="mt-2 text-sm text-red-300" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" :form="formId">Add</AppButton>
    </template>
  </BaseDialog>
</template>
