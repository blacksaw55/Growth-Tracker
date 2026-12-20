<script setup lang="ts">
import { Save, TriangleAlert } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { CORE_ROADMAP_DAYS } from '@/data/learningRoadmap'
import { useLearningStore } from '@/stores/learning'
import { CHALLENGE_LIMITS, usePreferencesStore } from '@/stores/preferences'
import { addDaysISO, COMMON_TIME_ZONES, formatShortDate, isISODate, parseISODate } from '@/utils/date'
import { formatMinutes } from '@/utils/progress'

/** Challenge start date, length, time zone and weekly learning goals. */
const preferences = usePreferencesStore()
const { challengeSettings, challenge } = storeToRefs(preferences)
const { weeklyCapacityMinutes } = storeToRefs(useLearningStore())

const ids = { start: useId(), length: useId(), zone: useId(), goal: useId(), topics: useId() }

const draft = ref({ ...challengeSettings.value, weeklyGoalHours: challengeSettings.value.weeklyGoalMinutes / 60 })
watch(challengeSettings, (s) => (draft.value = { ...s, weeklyGoalHours: s.weeklyGoalMinutes / 60 }))

const message = ref<{ tone: 'success' | 'error'; text: string } | null>(null)
const zones = computed(() =>
  COMMON_TIME_ZONES.includes(draft.value.timeZone as (typeof COMMON_TIME_ZONES)[number])
    ? [...COMMON_TIME_ZONES]
    : [draft.value.timeZone, ...COMMON_TIME_ZONES],
)

const dirty = computed(() => {
  const s = challengeSettings.value
  const d = draft.value
  return (
    d.challengeStartDate !== s.challengeStartDate ||
    d.challengeLengthDays !== s.challengeLengthDays ||
    d.timeZone !== s.timeZone ||
    Math.round(d.weeklyGoalHours * 60) !== s.weeklyGoalMinutes ||
    d.weeklyTopicGoal !== s.weeklyTopicGoal
  )
})
const startChanged = computed(() => draft.value.challengeStartDate !== challengeSettings.value.challengeStartDate)

const short = (iso: string) => formatShortDate(parseISODate(iso))
/** Preview of the phases for the date being edited. */
const phases = computed(() => {
  const start = draft.value.challengeStartDate
  const length = Number(draft.value.challengeLengthDays)
  if (!isISODate(start) || !Number.isInteger(length) || length < CORE_ROADMAP_DAYS) return null
  return {
    core: `${short(start)} – ${short(addDaysISO(start, CORE_ROADMAP_DAYS - 1))}`,
    buffer: length > CORE_ROADMAP_DAYS ? `${short(addDaysISO(start, CORE_ROADMAP_DAYS))} – ${short(addDaysISO(start, length - 1))}` : null,
    bufferDays: length - CORE_ROADMAP_DAYS,
  }
})

function save(): void {
  const { weeklyGoalHours, ...rest } = draft.value
  const result = preferences.setChallengeSettings(
    { ...rest, challengeLengthDays: Number(rest.challengeLengthDays), weeklyTopicGoal: Number(rest.weeklyTopicGoal), weeklyGoalMinutes: Math.round(Number(weeklyGoalHours) * 60) },
    weeklyCapacityMinutes.value,
  )
  message.value = result.ok ? { tone: 'success', text: 'Saved. Upcoming study days were re-planned.' } : { tone: 'error', text: result.error }
}
</script>

<template>
  <BaseCard title="Challenge" :description="`Day ${challenge.currentDay} of ${challenge.totalDays} · ends ${short(challenge.endDate)}`">
    <form class="space-y-5" novalidate @submit.prevent="save">
      <div class="grid gap-4 sm:grid-cols-3">
        <div>
          <label :for="ids.start" class="mb-1.5 block text-xs font-medium text-ink-muted">Start date (Day 1)</label>
          <input :id="ids.start" v-model="draft.challengeStartDate" type="date" class="field-input" required />
        </div>
        <div>
          <label :for="ids.length" class="mb-1.5 block text-xs font-medium text-ink-muted">Length (days)</label>
          <input
            :id="ids.length"
            v-model.number="draft.challengeLengthDays"
            type="number"
            inputmode="numeric"
            :min="CHALLENGE_LIMITS.minDays"
            :max="CHALLENGE_LIMITS.maxDays"
            class="field-input"
          />
        </div>
        <div>
          <label :for="ids.zone" class="mb-1.5 block text-xs font-medium text-ink-muted">Time zone</label>
          <select :id="ids.zone" v-model="draft.timeZone" class="field-input">
            <option v-for="zone in zones" :key="zone" :value="zone">{{ zone.replace('_', ' ') }}</option>
          </select>
        </div>
      </div>

      <div v-if="phases" class="grid gap-2 text-xs sm:grid-cols-2">
        <p class="rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-ink-muted">
          <span class="font-medium text-ink">16 core weeks</span> · days 1–{{ CORE_ROADMAP_DAYS }} · {{ phases.core }}
        </p>
        <p class="rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-ink-muted">
          <template v-if="phases.buffer">
            <span class="font-medium text-ink">Buffer</span> · {{ phases.bufferDays }} days · {{ phases.buffer }} — revision, catch-up, project completion, mock interviews
          </template>
          <template v-else>No buffer days</template>
        </p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label :for="ids.goal" class="mb-1.5 block text-xs font-medium text-ink-muted">Weekly study goal (hours)</label>
          <input :id="ids.goal" v-model.number="draft.weeklyGoalHours" type="number" inputmode="decimal" min="1" step="0.5" class="field-input" />
          <p class="mt-1 text-[11px] text-ink-faint">Up to {{ formatMinutes(weeklyCapacityMinutes) }} — your weekly study slots.</p>
        </div>
        <div>
          <label :for="ids.topics" class="mb-1.5 block text-xs font-medium text-ink-muted">Topics to finish per week</label>
          <input
            :id="ids.topics"
            v-model.number="draft.weeklyTopicGoal"
            type="number"
            inputmode="numeric"
            :min="CHALLENGE_LIMITS.weeklyTopicGoal.min"
            :max="CHALLENGE_LIMITS.weeklyTopicGoal.max"
            class="field-input"
          />
          <p class="mt-1 text-[11px] text-ink-faint">The roadmap has 3–6 topics per week.</p>
        </div>
      </div>

      <p v-if="startChanged" class="flex items-start gap-2 text-xs text-warning" role="status">
        <TriangleAlert class="mt-px size-3.5 shrink-0" aria-hidden="true" />
        Changing the start date moves the roadmap weeks and re-plans upcoming days. Completed topics, notes and logged time are kept.
      </p>

      <div class="flex flex-wrap items-center justify-end gap-3">
        <p
          v-if="message"
          class="mr-auto text-xs"
          :class="message.tone === 'success' ? 'text-success' : 'text-red-300'"
          :role="message.tone === 'error' ? 'alert' : 'status'"
        >
          {{ message.text }}
        </p>
        <AppButton type="submit" variant="primary" :disabled="!dirty"><Save /> Save changes</AppButton>
      </div>
    </form>
  </BaseCard>
</template>
