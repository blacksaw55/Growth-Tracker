<script setup lang="ts">
import { Dumbbell, Footprints, Moon } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { nowMinutes, useNow } from '@/composables/useNow'
import { useDashboardStore } from '@/stores/dashboard'
import { toMinutes } from '@/utils/date'
import ScheduleItemRow from './ScheduleItemRow.vue'

const store = useDashboardStore()
const { schedule, scheduleProgress, dayKind } = storeToRefs(store)
useNow()
const error = ref<string | null>(null)

function toggle(id: string, completed: boolean): void {
  const result = store.setScheduleItemCompleted(id, completed)
  error.value = result.ok ? null : result.error
}

/** The block we are currently in: the last item that has started, unless it has an end time that has passed. */
const currentItemId = computed(() => {
  const minutes = nowMinutes.value
  const current = schedule.value.filter((item) => toMinutes(item.time) <= minutes).at(-1)
  if (!current || (current.until && toMinutes(current.until) <= minutes)) return null
  return current.id
})
</script>

<template>
  <BaseCard title="Today’s schedule" :description="`${scheduleProgress.completed} of ${scheduleProgress.total} activities done`">
    <template #actions>
      <AppBadge :tone="dayKind === 'workout' ? 'accent' : 'neutral'">
        <Dumbbell v-if="dayKind === 'workout'" />
        <Footprints v-else-if="dayKind === 'recovery'" />
        <Moon v-else />
        {{ dayKind === 'workout' ? 'Gym day' : dayKind === 'recovery' ? 'Recovery day' : 'Rest day' }}
      </AppBadge>
    </template>

    <div class="mb-3 flex items-center gap-3">
      <ProgressBar class="flex-1" :value="scheduleProgress.percent" label="Schedule completion" />
      <span class="text-xs tabular-nums text-ink-muted">{{ scheduleProgress.percent }}%</span>
    </div>

    <ol class="-mx-2">
      <ScheduleItemRow
        v-for="(item, index) in schedule"
        :key="item.id"
        :item="item"
        :is-current="item.id === currentItemId"
        :is-last="index === schedule.length - 1"
        @toggle="toggle(item.id, $event)"
      />
    </ol>
    <p v-if="error" class="mt-2 text-xs text-red-300" role="alert">{{ error }}</p>
    <p class="mt-3 text-[11px] text-ink-faint">Gym and meal ticks are the same as on Fitness &amp; Diet. Optional items don’t lower the percentage.</p>
  </BaseCard>
</template>
