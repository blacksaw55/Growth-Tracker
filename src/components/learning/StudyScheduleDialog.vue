<script setup lang="ts">
import { Plus, RotateCcw, Trash2 } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { createDefaultStudySlots, STUDY_SLOT_KIND_LABEL } from '@/data/defaultStudySchedule'
import { TOPIC_LIMITS, useLearningStore } from '@/stores/learning'
import type { StudySlot, StudySlotKind } from '@/types/learning'
import { minutesBetween, toMinutes, WEEKDAYS_MONDAY_FIRST, weekdayName } from '@/utils/date'
import { createId } from '@/utils/id'
import { formatMinutes } from '@/utils/progress'

/** Edits a draft copy of the weekly study schedule; nothing changes until Save. */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const learning = useLearningStore()
const { schedule, monthSummaries } = storeToRefs(learning)

const draft = ref<StudySlot[]>([])
const error = ref<string | null>(null)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    draft.value = schedule.value.map((s) => ({ ...s }))
    error.value = null
  },
  { immediate: true },
)

const KINDS = Object.entries(STUDY_SLOT_KIND_LABEL) as [StudySlotKind, string][]

const slotsFor = (weekday: number) =>
  draft.value.filter((s) => s.weekday === weekday).sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
const dayMinutes = (weekday: number) => slotsFor(weekday).reduce((sum, s) => sum + minutesBetween(s.start, s.end), 0)
const totalMinutes = computed(() => draft.value.reduce((sum, s) => sum + minutesBetween(s.start, s.end), 0))
const busiestWeek = computed(() => Math.max(0, ...monthSummaries.value.flatMap((m) => m.weeks.map((w) => w.plannedMinutes))))

function addSlot(weekday: number): void {
  const last = slotsFor(weekday).at(-1)
  const start = last ? last.end : '20:00'
  const startMin = toMinutes(start)
  const endMin = Math.min(startMin + 60, 23 * 60 + 59)
  const end = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`
  draft.value.push({ id: createId('slot'), weekday, start, end, kind: 'study', label: 'Study session' })
}

function removeSlot(id: string): void {
  draft.value = draft.value.filter((s) => s.id !== id)
}

function save(): void {
  const result = learning.saveSchedule(draft.value)
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" size="lg" title="Weekly study schedule" description="Learning is planned only inside these slots." @close="emit('close')">
    <div class="space-y-4">
      <section v-for="weekday in WEEKDAYS_MONDAY_FIRST" :key="weekday" :aria-label="weekdayName(weekday)">
        <div class="mb-2 flex items-center justify-between">
          <h3 class="text-sm font-medium text-ink">
            {{ weekdayName(weekday) }}
            <span class="ml-1 text-xs font-normal text-ink-faint">{{ dayMinutes(weekday) ? formatMinutes(dayMinutes(weekday)) : 'No study' }}</span>
          </h3>
          <AppButton size="sm" variant="ghost" @click="addSlot(weekday)"><Plus /> Add slot</AppButton>
        </div>
        <ul v-if="slotsFor(weekday).length" class="space-y-2">
          <li
            v-for="slot in slotsFor(weekday)"
            :key="slot.id"
            class="grid grid-cols-2 gap-2 rounded-lg border border-line bg-surface-2/40 p-2.5 sm:grid-cols-[7rem_7rem_1fr_8rem_auto] sm:items-center"
          >
            <input v-model="slot.start" type="time" class="field-input" :aria-label="`${weekdayName(weekday)} slot start`" />
            <input v-model="slot.end" type="time" class="field-input" :aria-label="`${weekdayName(weekday)} slot end`" />
            <input
              v-model="slot.label"
              class="field-input col-span-2 sm:col-span-1"
              :maxlength="TOPIC_LIMITS.slotLabel"
              :aria-label="`${weekdayName(weekday)} slot name`"
            />
            <select v-model="slot.kind" class="field-input" :aria-label="`${weekdayName(weekday)} slot type`">
              <option v-for="[value, label] in KINDS" :key="value" :value="value">{{ label }}</option>
            </select>
            <button
              type="button"
              class="justify-self-end rounded-md p-2 text-ink-faint transition-colors hover:bg-surface-3 hover:text-ink"
              :aria-label="`Remove ${weekdayName(weekday)} slot ${slot.label}`"
              @click="removeSlot(slot.id)"
            >
              <Trash2 class="size-4" />
            </button>
          </li>
        </ul>
      </section>

      <div class="rounded-lg border border-line bg-surface-2/40 p-3 text-xs">
        <p class="text-ink-muted">
          Weekly total: <span class="font-medium text-ink">{{ formatMinutes(totalMinutes) }}</span>
        </p>
        <p v-if="totalMinutes < busiestWeek" class="mt-1 text-warning">
          Your busiest roadmap week needs {{ formatMinutes(busiestWeek) }}. Weeks above the new total will be flagged so you can shorten them.
        </p>
      </div>
      <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
    </div>

    <template #footer>
      <AppButton variant="ghost" class="mr-auto" @click="draft = createDefaultStudySlots()"><RotateCcw /> Reset to default</AppButton>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" @click="save">Save schedule</AppButton>
    </template>
  </BaseDialog>
</template>
