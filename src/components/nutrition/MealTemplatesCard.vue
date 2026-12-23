<script setup lang="ts">
import { Pencil, Plus, Trash2 } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import { sumItems } from '@/services/nutrition'
import { useNutritionStore } from '@/stores/nutrition'
import { usePreferencesStore } from '@/stores/preferences'
import type { MealSlotId, MealTemplate } from '@/types/nutrition'
import MealTemplateDialog from './MealTemplateDialog.vue'

/** The options available for each meal. Editing one never changes past days. */
const nutrition = useNutritionStore()
const { slots, templates } = storeToRefs(nutrition)
const { eggsEnabled } = storeToRefs(usePreferencesStore())

const slotId = ref<MealSlotId>('breakfast')
const slot = computed(() => slots.value.find((s) => s.id === slotId.value) ?? null)
const options = computed(() => templates.value.filter((t) => t.slotId === slotId.value))

const dialogOpen = ref(false)
const editing = ref<MealTemplate | null>(null)
const deleting = ref<MealTemplate | null>(null)
const error = ref<string | null>(null)

function open(template: MealTemplate | null): void {
  editing.value = template
  dialogOpen.value = true
}

function confirmDelete(): void {
  if (deleting.value) {
    const result = nutrition.deleteTemplate(deleting.value.id)
    error.value = result.ok ? null : result.error
  }
  deleting.value = null
}

function totals(template: MealTemplate): string {
  const t = sumItems(nutrition.portionsToLogged(template.items), false)
  return `≈ ${t.kcal} kcal · ${Math.round(t.proteinG)} g protein${t.unknownItems ? ` + ${t.unknownItems} PG item${t.unknownItems > 1 ? 's' : ''}` : ''}`
}
</script>

<template>
  <div class="space-y-3">
    <select v-model="slotId" class="field-input sm:w-64" aria-label="Meal">
      <option v-for="s in slots" :key="s.id" :value="s.id">{{ s.label }}</option>
    </select>
    <ul class="space-y-2">
      <li v-for="t in options" :key="t.id" class="rounded-lg border border-line bg-surface-2/40 px-3 py-2.5">
        <div class="flex items-start gap-2">
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2 text-sm text-ink">
              {{ t.name }}
              <AppBadge v-if="t.requiresEggs" :tone="eggsEnabled ? 'neutral' : 'warning'">{{ eggsEnabled ? 'Eggs' : 'Eggs — off in settings' }}</AppBadge>
              <AppBadge v-if="t.isCustom" tone="accent">Yours</AppBadge>
            </p>
            <p class="mt-0.5 text-xs text-ink-faint">{{ totals(t) }}</p>
          </div>
          <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-ink" :aria-label="`Edit ${t.name}`" @click="open(t)"><Pencil class="size-4" /></button>
          <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Delete ${t.name}`" @click="deleting = t"><Trash2 class="size-4" /></button>
        </div>
      </li>
    </ul>
    <AppButton size="sm" @click="open(null)"><Plus /> New option</AppButton>
    <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>

    <MealTemplateDialog :open="dialogOpen" :slot="slot" :template="editing" @close="dialogOpen = false" />
    <ConfirmDialog
      :open="deleting !== null"
      title="Delete meal option?"
      :description="`${deleting?.name ?? ''} will be removed. Days that used it switch to another option; past days keep their meals.`"
      @confirm="confirmDelete"
      @close="deleting = null"
    />
  </div>
</template>
