<script setup lang="ts">
import { Dumbbell, Moon } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useNow } from '@/composables/useNow'
import { useDashboardStore } from '@/stores/dashboard'
import { toMinutes } from '@/utils/date'
import ScheduleItemRow from './ScheduleItemRow.vue'

const store = useDashboardStore()
const { schedule, scheduleProgress, isWorkoutDay } = storeToRefs(store)
const now = useNow()

/** The block we are currently in: the last item that has started, unless it has an end time that has passed. */
const currentItemId = computed(() => {
  const minutes = now.value.getHours() * 60 + now.value.getMinutes()
  const current = schedule.value.filter((item) => toMinutes(item.time) <= minutes).at(-1)
  if (!current || (current.until && toMinutes(current.until) <= minutes)) return null
  return current.id
})
</script>

<template>
  <BaseCard title="Today’s schedule" :description="`${scheduleProgress.completed} of ${scheduleProgress.total} activities done`">
    <template #actions>
      <AppBadge :tone="isWorkoutDay ? 'accent' : 'neutral'">
        <Dumbbell v-if="isWorkoutDay" />
        <Moon v-else />
        {{ isWorkoutDay ? 'Gym day' : 'Rest day' }}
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
        @toggle="store.setScheduleItemCompleted(item.id, $event)"
      />
    </ol>
  </BaseCard>
</template>
