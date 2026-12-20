<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import type { LearningFilters, LearningMonth, TopicStatus } from '@/types/learning'

const filters = defineModel<LearningFilters>({ required: true })

defineProps<{
  months: readonly LearningMonth[]
  resultCount: number
}>()

const ids = { month: useId(), week: useId(), status: useId() }

const STATUS_OPTIONS: { value: TopicStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
]

const isFiltered = computed(() => filters.value.month !== 'all' || filters.value.week !== 'all' || filters.value.status !== 'all')

/**
 * Working copy: the model only updates after the parent re-renders, so
 * several changes in one tick must build on the latest local value.
 */
const current = ref<LearningFilters>({ ...filters.value })
watch(filters, (value) => (current.value = { ...value }))

function update<K extends keyof LearningFilters>(key: K, raw: string): void {
  const value = (raw === 'all' ? 'all' : key === 'status' ? raw : Number(raw)) as LearningFilters[K]
  current.value = { ...current.value, [key]: value }
  filters.value = current.value
}

function clear(): void {
  current.value = { month: 'all', week: 'all', status: 'all' }
  filters.value = current.value
}
</script>

<template>
  <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
    <div class="grid grid-cols-3 gap-2 sm:flex sm:gap-3">
      <div class="min-w-0 sm:w-48">
        <label :for="ids.month" class="mb-1 block text-[11px] text-ink-faint">Month</label>
        <select :id="ids.month" class="field-input" :value="filters.month" @change="update('month', ($event.target as HTMLSelectElement).value)">
          <option value="all">All months</option>
          <option v-for="m in months" :key="m.number" :value="m.number">Month {{ m.number }} · {{ m.title }}</option>
        </select>
      </div>
      <div class="min-w-0 sm:w-32">
        <label :for="ids.week" class="mb-1 block text-[11px] text-ink-faint">Week</label>
        <select :id="ids.week" class="field-input" :value="filters.week" @change="update('week', ($event.target as HTMLSelectElement).value)">
          <option value="all">All weeks</option>
          <option v-for="w in 4" :key="w" :value="w">Week {{ w }}</option>
        </select>
      </div>
      <div class="min-w-0 sm:w-40">
        <label :for="ids.status" class="mb-1 block text-[11px] text-ink-faint">Status</label>
        <select :id="ids.status" class="field-input" :value="filters.status" @change="update('status', ($event.target as HTMLSelectElement).value)">
          <option v-for="o in STATUS_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>
    </div>
    <div class="flex items-center gap-3 sm:ml-auto">
      <p class="text-xs text-ink-faint" aria-live="polite">{{ resultCount }} {{ resultCount === 1 ? 'topic' : 'topics' }}</p>
      <AppButton v-if="isFiltered" size="sm" variant="ghost" @click="clear">Clear filters</AppButton>
    </div>
  </div>
</template>
