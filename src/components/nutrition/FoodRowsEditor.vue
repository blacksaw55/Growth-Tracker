<script setup lang="ts">
import { Plus, X } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { UNIT_LABEL } from '@/data/foods'
import { toLoggedFood } from '@/services/nutrition'
import { useNutritionStore } from '@/stores/nutrition'
import type { FoodRow } from '@/types/nutrition'
import { formatItemNutrients, formatPer } from '@/utils/nutritionFormat'

/** Editable list of foods and amounts, with approximate nutrition per row. */
const rows = defineModel<FoodRow[]>({ required: true })
const props = withDefaults(defineProps<{ allowOptional?: boolean; extra?: boolean }>(), { allowOptional: false, extra: false })

const nutrition = useNutritionStore()
const { foodById } = storeToRefs(nutrition)
// Extra food leaves out water: it is logged with the water tracker so it's counted once.
const availableFoods = computed(() => (props.extra ? nutrition.extraFoods : nutrition.availableFoods))

const grouped = computed(() => {
  const groups: Record<string, typeof availableFoods.value> = {}
  for (const food of availableFoods.value) (groups[food.isCustom ? 'Your foods' : food.pgStaple ? 'PG food' : 'Foods'] ??= []).push(food)
  return groups
})

function estimate(row: FoodRow): string {
  const food = foodById.value.get(row.foodId)
  if (!food || !(row.quantity > 0)) return ''
  return formatItemNutrients(toLoggedFood(food, Number(row.quantity), 'preview'))
}

let counter = 0
function addRow(): void {
  rows.value = [...rows.value, { key: `new-${Date.now()}-${counter++}`, foodId: availableFoods.value[0]?.id ?? '', quantity: 1 }]
}

function remove(key: string): void {
  rows.value = rows.value.filter((r) => r.key !== key)
}
</script>

<template>
  <div class="space-y-3">
    <div v-for="(row, i) in rows" :key="row.key" class="rounded-lg border border-line bg-surface-2/40 p-3">
      <div class="grid grid-cols-[1fr_6.5rem_auto] items-end gap-2">
        <label class="block min-w-0">
          <span class="mb-1 block text-[11px] text-ink-faint">Food {{ i + 1 }}</span>
          <select v-model="row.foodId" class="field-input">
            <optgroup v-for="(foods, label) in grouped" :key="label" :label="label">
              <option v-for="food in foods" :key="food.id" :value="food.id">{{ food.name }}</option>
            </optgroup>
          </select>
        </label>
        <label class="block">
          <span class="mb-1 block text-[11px] text-ink-faint">Amount ({{ UNIT_LABEL[foodById.get(row.foodId)?.unit ?? 'g'] }})</span>
          <input v-model.number="row.quantity" type="number" inputmode="decimal" min="0" step="any" class="field-input" />
        </label>
        <button type="button" class="mb-0.5 flex size-9 items-center justify-center rounded-md text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Remove food ${i + 1}`" @click="remove(row.key)">
          <X class="size-4" />
        </button>
      </div>
      <p class="mt-1.5 flex flex-wrap gap-x-2 text-[11px] text-ink-faint">
        <span v-if="foodById.get(row.foodId)">{{ formatPer(foodById.get(row.foodId)!) }}</span>
        <span v-if="estimate(row)" class="text-ink-muted">{{ estimate(row) }}</span>
        <label v-if="allowOptional" class="ml-auto inline-flex cursor-pointer items-center gap-1.5">
          <input v-model="row.optional" type="checkbox" class="accent-[var(--color-accent)]" /> optional
        </label>
      </p>
    </div>
    <AppButton size="sm" @click="addRow"><Plus /> Add food</AppButton>
  </div>
</template>
