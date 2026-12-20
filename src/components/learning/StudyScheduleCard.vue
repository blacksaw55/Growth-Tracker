<script setup lang="ts">
import { Pencil, TriangleAlert } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { todayISO } from '@/composables/useNow'
import { STUDY_SLOT_KIND_LABEL } from '@/data/defaultStudySchedule'
import { useLearningStore } from '@/stores/learning'
import { formatTimeRange, parseISODate, WEEKDAYS_MONDAY_FIRST, weekdayName } from '@/utils/date'
import { formatMinutes } from '@/utils/progress'
import StudyScheduleDialog from './StudyScheduleDialog.vue'

const learning = useLearningStore()
const { weeklyCapacityMinutes, overCapacityWeeks } = storeToRefs(learning)
const editing = ref(false)
const todayWeekday = () => parseISODate(todayISO.value).getDay()
</script>

<template>
  <BaseCard title="Weekly study schedule" :description="`${formatMinutes(weeklyCapacityMinutes)} of study time per week`">
    <template #actions>
      <AppButton size="sm" @click="editing = true"><Pencil /> Edit schedule</AppButton>
    </template>

    <ul class="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <li
        v-for="weekday in WEEKDAYS_MONDAY_FIRST"
        :key="weekday"
        class="rounded-lg border p-3"
        :class="weekday === todayWeekday() ? 'border-accent/30 bg-accent/[0.04]' : 'border-line bg-surface-2/30'"
      >
        <p class="flex items-baseline justify-between text-sm">
          <span class="font-medium text-ink">{{ weekdayName(weekday) }}</span>
          <span class="text-xs tabular-nums text-ink-faint">{{ learning.capacityForWeekday(weekday) ? formatMinutes(learning.capacityForWeekday(weekday)) : '—' }}</span>
        </p>
        <ul v-if="learning.slotsForWeekday(weekday).length" class="mt-2 space-y-1">
          <li v-for="slot in learning.slotsForWeekday(weekday)" :key="slot.id" class="text-xs text-ink-muted">
            <span class="tabular-nums text-ink">{{ formatTimeRange(slot.start, slot.end) }}</span>
            · {{ slot.label }}
            <span class="text-ink-faint">({{ STUDY_SLOT_KIND_LABEL[slot.kind] }})</span>
          </li>
        </ul>
        <p v-else class="mt-2 text-xs text-ink-faint">No study planned</p>
      </li>
    </ul>

    <p v-if="overCapacityWeeks.length" class="mt-4 flex items-start gap-2 text-xs text-warning" role="status">
      <TriangleAlert class="mt-px size-3.5 shrink-0" aria-hidden="true" />
      {{ overCapacityWeeks.length }} roadmap {{ overCapacityWeeks.length === 1 ? 'week is' : 'weeks are' }} planned beyond this schedule
      ({{ overCapacityWeeks.map((w) => `M${w.month} W${w.week}`).join(', ') }}). Shorten estimates or add slots.
    </p>

    <StudyScheduleDialog :open="editing" @close="editing = false" />
  </BaseCard>
</template>
