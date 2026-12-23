<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import CollapsibleSection from '@/components/common/CollapsibleSection.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useFitnessStore } from '@/stores/fitness'
import PersonalBests from './PersonalBests.vue'
import WorkoutAnalytics from './WorkoutAnalytics.vue'
import WorkoutHistory from './WorkoutHistory.vue'
import WorkoutScheduleEditor from './WorkoutScheduleEditor.vue'
import WorkoutTemplatesCard from './WorkoutTemplatesCard.vue'

const fitness = useFitnessStore()
const { weekAttendance, challengeAttendance, history, bests, schedule, thisMonth } = storeToRefs(fitness)

const stats = computed(() => [
  { label: 'This week', value: `${weekAttendance.value.completed}/${weekAttendance.value.planned}`, hint: weekAttendance.value.extra ? `+${weekAttendance.value.extra} extra` : 'workouts done', progress: weekAttendance.value.percent },
  challengeAttendance.value.planned
    ? { label: 'Since day 1', value: `${challengeAttendance.value.percent}%`, hint: `${challengeAttendance.value.completed} of ${challengeAttendance.value.planned} gym days`, progress: challengeAttendance.value.percent }
    : { label: 'Since day 1', value: '—', hint: 'no gym days yet', progress: null },
  { label: 'Workouts logged', value: String(history.value.length), hint: 'all time', progress: null },
  { label: 'Personal bests', value: String(bests.value.length), hint: 'exercises tracked', progress: null },
])
const planSummary = computed(() =>
  schedule.value.filter((d) => d.kind === 'workout').length + ' gym days · ' + schedule.value.filter((d) => d.kind === 'recovery').length + ' recovery · ' + schedule.value.filter((d) => d.kind === 'rest').length + ' rest',
)
</script>

<template>
  <div class="space-y-6">
    <dl class="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <div v-for="s in stats" :key="s.label" class="rounded-xl border border-line bg-surface p-3 sm:p-4">
        <dt class="text-xs text-ink-muted">{{ s.label }}</dt>
        <dd class="mt-1 text-xl font-semibold tabular-nums text-ink">{{ s.value }}</dd>
        <dd class="text-[11px] text-ink-faint">{{ s.hint }}</dd>
        <dd v-if="s.progress !== null" class="mt-2"><ProgressBar :value="s.progress" :label="s.label" /></dd>
      </div>
    </dl>
    <p class="-mt-3 text-[11px] text-ink-faint">Only planned gym days count. Recovery and rest days never lower your consistency.</p>

    <CollapsibleSection title="History" :summary="`${history.length} finished workout${history.length === 1 ? '' : 's'}`" storage-key="fitness-history" open-on-mobile>
      <WorkoutHistory />
    </CollapsibleSection>
    <CollapsibleSection title="Monthly analytics" :summary="thisMonth.planned ? `${thisMonth.percent}% attendance this month` : 'Attendance, strength and PBs by month'" storage-key="fitness-analytics">
      <WorkoutAnalytics />
    </CollapsibleSection>
    <CollapsibleSection title="Personal bests" :summary="bests.length ? `${bests.length} exercises` : 'None yet'" storage-key="fitness-pbs">
      <PersonalBests />
    </CollapsibleSection>
    <CollapsibleSection title="Weekly schedule" :summary="planSummary" storage-key="fitness-schedule">
      <WorkoutScheduleEditor />
    </CollapsibleSection>
    <CollapsibleSection title="Workout templates" summary="Exercises, sets and rep ranges" storage-key="fitness-templates">
      <WorkoutTemplatesCard />
    </CollapsibleSection>
  </div>
</template>
