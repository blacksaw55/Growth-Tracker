<script setup lang="ts">
import { Pencil, Scale, Trash2 } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { reactive, ref, useId } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { todayISO } from '@/composables/useNow'
import { useWeightStore } from '@/stores/weight'
import type { WeightEntry } from '@/types/weight'
import { formatShortDate, parseISODate } from '@/utils/date'

/** All weigh-ins, newest first, with edit and delete. */
const weight = useWeightStore()
const { recentFirst } = storeToRefs(weight)

const editing = ref<WeightEntry | null>(null)
const deleting = ref<WeightEntry | null>(null)
const form = reactive({ date: '', kg: 0, note: '' })
const error = ref<string | null>(null)
const formId = useId()

function openEdit(entry: WeightEntry): void {
  editing.value = entry
  Object.assign(form, { date: entry.date, kg: entry.weightKg, note: entry.note })
  error.value = null
}

function save(): void {
  if (!editing.value) return
  const result = weight.updateEntry(editing.value.id, form.date, Number(form.kg), form.note)
  if (!result.ok) {
    error.value = result.error
    return
  }
  editing.value = null
}

function confirmDelete(): void {
  if (deleting.value) weight.deleteEntry(deleting.value.id)
  deleting.value = null
}
</script>

<template>
  <div>
    <EmptyState v-if="!recentFirst.length" :icon="Scale" title="No weigh-ins yet" description="Your starting weight is a baseline only — nothing is filled in for you." />
    <ul v-else class="divide-y divide-line rounded-lg border border-line">
      <li v-for="entry in recentFirst" :key="entry.id" class="flex items-center gap-2 px-3 py-2">
        <span class="min-w-0 flex-1">
          <span class="block text-sm tabular-nums text-ink">{{ entry.weightKg.toFixed(1) }} kg</span>
          <span class="block truncate text-xs text-ink-faint">{{ formatShortDate(parseISODate(entry.date)) }}{{ entry.note ? ` · ${entry.note}` : '' }}</span>
        </span>
        <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-ink" :aria-label="`Edit weigh-in of ${entry.date}`" @click="openEdit(entry)"><Pencil class="size-4" /></button>
        <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Delete weigh-in of ${entry.date}`" @click="deleting = entry"><Trash2 class="size-4" /></button>
      </li>
    </ul>

    <BaseDialog :open="editing !== null" title="Edit weigh-in" @close="editing = null">
      <form :id="formId" class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="save">
        <label class="block">
          <span class="mb-1.5 block text-xs font-medium text-ink-muted">Weight (kg)</span>
          <input v-model.number="form.kg" type="number" inputmode="decimal" step="0.1" class="field-input" />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-xs font-medium text-ink-muted">Date</span>
          <input v-model="form.date" type="date" :max="todayISO" class="field-input" />
        </label>
        <label class="block sm:col-span-2">
          <span class="mb-1.5 block text-xs font-medium text-ink-muted">Note</span>
          <input v-model="form.note" maxlength="200" class="field-input" />
        </label>
        <p v-if="error" class="text-sm text-red-300 sm:col-span-2" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <AppButton variant="ghost" @click="editing = null">Cancel</AppButton>
        <AppButton variant="primary" type="submit" :form="formId">Save</AppButton>
      </template>
    </BaseDialog>
    <ConfirmDialog
      :open="deleting !== null"
      title="Delete this weigh-in?"
      :description="`${deleting ? deleting.weightKg.toFixed(1) : ''} kg on ${deleting ? formatShortDate(parseISODate(deleting.date)) : ''} will be removed. This can’t be undone.`"
      @confirm="confirmDelete"
      @close="deleting = null"
    />
  </div>
</template>
