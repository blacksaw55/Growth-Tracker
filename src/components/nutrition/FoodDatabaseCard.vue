<script setup lang="ts">
import { Pencil, Plus, Trash2 } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import { NUTRITION_SOURCE_NOTE } from '@/data/foods'
import { useNutritionStore } from '@/stores/nutrition'
import type { FoodItem } from '@/types/nutrition'
import { formatPer } from '@/utils/nutritionFormat'
import CustomFoodDialog from './CustomFoodDialog.vue'

/** The reusable food list with approximate values; add your own foods. */
const nutrition = useNutritionStore()
const { availableFoods } = storeToRefs(nutrition)

const query = ref('')
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? availableFoods.value.filter((f) => f.name.toLowerCase().includes(q)) : availableFoods.value
})

const dialogOpen = ref(false)
const editing = ref<FoodItem | null>(null)
const deleting = ref<FoodItem | null>(null)
const error = ref<string | null>(null)

function open(food: FoodItem | null): void {
  editing.value = food
  dialogOpen.value = true
}

function confirmDelete(): void {
  if (deleting.value) {
    const result = nutrition.deleteCustomFood(deleting.value.id)
    error.value = result.ok ? null : result.error
  }
  deleting.value = null
}

const value = (n: number | null, unit: string) => (n === null ? 'not estimated' : `${n}${unit}`)
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-col gap-2 sm:flex-row">
      <input v-model="query" type="search" class="field-input" placeholder="Search foods" aria-label="Search foods" />
      <AppButton class="shrink-0" @click="open(null)"><Plus /> Add food</AppButton>
    </div>
    <ul class="divide-y divide-line rounded-lg border border-line">
      <li v-for="food in shown" :key="food.id" class="flex items-center gap-2 px-3 py-2">
        <div class="min-w-0 flex-1">
          <p class="flex flex-wrap items-center gap-2 text-sm text-ink">
            {{ food.name }}
            <AppBadge v-if="food.isCustom" tone="accent">Yours</AppBadge>
            <AppBadge v-if="food.pgStaple" tone="neutral">PG</AppBadge>
          </p>
          <p class="text-xs tabular-nums text-ink-faint">
            {{ formatPer(food) }}: {{ value(food.kcal, ' kcal') }} · {{ value(food.proteinG, ' g protein') }}
          </p>
          <p v-if="food.note" class="text-[11px] text-ink-faint">{{ food.note }}</p>
        </div>
        <template v-if="food.isCustom">
          <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-ink" :aria-label="`Edit ${food.name}`" @click="open(food)"><Pencil class="size-4" /></button>
          <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Delete ${food.name}`" @click="deleting = food"><Trash2 class="size-4" /></button>
        </template>
      </li>
    </ul>
    <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
    <p class="text-[11px] text-ink-faint">{{ NUTRITION_SOURCE_NOTE }}</p>

    <CustomFoodDialog :open="dialogOpen" :food="editing" @close="dialogOpen = false" />
    <ConfirmDialog
      :open="deleting !== null"
      title="Delete this food?"
      :description="`${deleting?.name ?? ''} will be removed from the list. Days you already logged keep their values.`"
      @confirm="confirmDelete"
      @close="deleting = null"
    />
  </div>
</template>
