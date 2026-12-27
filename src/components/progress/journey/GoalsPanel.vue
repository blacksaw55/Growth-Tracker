<script setup lang="ts">
import { Pencil, Plus, Target, Trash2 } from '@lucide/vue'
import { computed, ref, useId } from 'vue'
import { RouterLink } from 'vue-router'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { todayISO } from '@/composables/useNow'
import type { JourneyContext } from '@/services/journey/context'
import { AREA_LABELS } from '@/services/journey/fields'
import { allGoalStatuses, configuredGoals, goalNumber, targetChanges, targetText, type GoalStatus } from '@/services/journey/goals'
import { useJourneyStore } from '@/stores/journey'
import type { ChallengeGoal } from '@/types/journey'
import { shortDate } from '../format'
import GoalDialog from './GoalDialog.vue'

const props = defineProps<{ ctx: JourneyContext }>()
const journey = useJourneyStore()
const rank = { high: 0, medium: 1, low: 2 }
const order = { overdue: 0, active: 1, achieved: 2, dropped: 3 }
const list = computed(() => allGoalStatuses(props.ctx).sort((a, b) => order[a.state] - order[b.state] || rank[a.goal.priority] - rank[b.goal.priority]))
const configured = computed(() => configuredGoals(props.ctx))
const editing = ref<ChallengeGoal | null>(null)
const open = ref(false)
const removing = ref<ChallengeGoal | null>(null)
const error = ref<Record<string, string>>({})
const values = ref<Record<string, number | ''>>({})
const dates = ref<Record<string, string>>({})
const uid = useId()
const badge = { achieved: { tone: 'success', text: 'Reached' }, active: { tone: 'neutral', text: 'In progress' }, overdue: { tone: 'warning', text: 'Deadline passed' }, dropped: { tone: 'neutral', text: 'Stopped' } } as const

function edit(goal: ChallengeGoal | null): void {
  editing.value = goal
  open.value = true
}
function log(s: GoalStatus, value: number | null): void {
  const date = dates.value[s.goal.id] || todayISO.value
  const result = journey.logGoalProgress(s.goal.id, date, value)
  error.value[s.goal.id] = result.ok ? '' : result.error
  if (result.ok) values.value[s.goal.id] = ''
}
function submit(s: GoalStatus): void {
  const v = values.value[s.goal.id]
  if (v === '' || v === undefined) return void (error.value[s.goal.id] = 'Enter a number.')
  log(s, Number(v))
}
function tick(s: GoalStatus, done: boolean): void {
  const result = journey.setGoalCompleted(s.goal.id, done ? dates.value[s.goal.id] || todayISO.value : null)
  error.value[s.goal.id] = result.ok ? '' : result.error
}
const doneOn = (s: GoalStatus) => (s.goal.progress[dates.value[s.goal.id] || todayISO.value] ?? 0) > 0
const startText = (s: GoalStatus) => (!s.start ? 'Start not recorded' : `Start ${goalNumber(s.goal, s.start.value)} (${s.start.from === 'typed' ? 'typed in' : `first record, ${shortDate(s.start.date)}`})`)
const originalNote = (s: GoalStatus) => {
  const changes = targetChanges(s.goal)
  if (!changes.length) return null
  return `Original target: ${targetText(s.goal, s.goal.original)}${s.goal.original.deadline ? ` by ${shortDate(s.goal.original.deadline)}` : ''}${s.originalAchievedOn ? `, reached ${shortDate(s.originalAchievedOn)}` : ''}. Changed ${changes.map((c) => shortDate(c.date)).join(', ')}.`
}
</script>

<template>
  <div class="space-y-6">
    <BaseCard title="Your goals" description="What you want from this challenge. Changing a target never changes the original.">
      <template #actions><AppButton size="sm" variant="primary" @click="edit(null)"><Plus /> Add goal</AppButton></template>
      <EmptyState v-if="!list.length" :icon="Target" title="No goals yet" description="Add study hours, projects to build, a strength target, a body measurement or anything of your own." />
      <ul v-else class="space-y-3">
        <li v-for="s in list" :key="s.goal.id" class="rounded-lg border border-line p-4">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="break-words text-sm font-medium text-ink">{{ s.goal.title }}</h3>
              <p class="mt-0.5 text-xs text-ink-faint">{{ AREA_LABELS[s.goal.area] }}<template v-if="s.goal.priority !== 'medium'">, {{ s.goal.priority }} priority</template><template v-if="s.target.deadline">, due {{ shortDate(s.target.deadline) }}</template></p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <AppBadge :tone="badge[s.state].tone">{{ badge[s.state].text }}</AppBadge>
              <AppButton size="sm" variant="ghost" class="size-9 px-0!" :aria-label="`Edit ${s.goal.title}`" @click="edit(s.goal)"><Pencil /></AppButton>
              <AppButton size="sm" variant="ghost" class="size-9 px-0!" :aria-label="`Delete ${s.goal.title}`" @click="removing = s.goal"><Trash2 /></AppButton>
            </div>
          </div>
          <p v-if="s.goal.description" class="mt-2 whitespace-pre-wrap break-words text-xs text-ink-muted">{{ s.goal.description }}</p>
          <template v-if="s.goal.kind !== 'complete' && s.goal.kind !== 'milestone'">
            <p class="mt-3 text-sm text-ink"><span class="font-semibold tabular-nums">{{ goalNumber(s.goal, s.value) }}</span> <span class="text-ink-muted">now, target {{ targetText(s.goal, s.target) }}</span></p>
            <ProgressBar v-if="s.percent !== null" class="mt-2" :value="s.percent" :label="`${s.goal.title} progress`" :tone="s.state === 'achieved' ? 'success' : 'accent'" />
            <p class="mt-2 text-xs text-ink-faint">
              {{ s.goal.kind === 'consistency' ? `Counts from ${shortDate(s.goal.startDate)}` : startText(s) }}<template v-if="s.percent !== null">, {{ s.percent }}% of the way</template><template v-if="s.achievedOn">, reached {{ shortDate(s.achievedOn) }}</template><template v-else-if="s.onTarget !== null && s.percent === null">. {{ s.onTarget ? 'On target now' : 'Not on target now' }}; judged at the {{ s.target.deadline ? 'deadline' : 'end of the challenge' }}</template>
            </p>
          </template>
          <p v-else-if="s.achievedOn" class="mt-3 text-sm text-success">Done on {{ shortDate(s.achievedOn) }}</p>
          <p v-if="originalNote(s)" class="mt-1 text-xs text-ink-faint">{{ originalNote(s) }}</p>

          <div v-if="!s.goal.dropped && (s.goal.measure === 'manual')" class="mt-3 flex flex-wrap items-end gap-2">
            <div><label :for="`${uid}-d-${s.goal.id}`" class="mb-1 block text-[11px] text-ink-faint">Date</label><input :id="`${uid}-d-${s.goal.id}`" type="date" class="field-input w-40!" :max="todayISO" :value="dates[s.goal.id] ?? todayISO" @change="dates[s.goal.id] = ($event.target as HTMLInputElement).value" /></div>
            <AppButton v-if="s.goal.kind === 'complete' || s.goal.kind === 'milestone'" class="min-h-10" @click="tick(s, !s.achievedOn)">{{ s.achievedOn ? 'Mark as not done' : 'Mark as done' }}</AppButton>
            <AppButton v-else-if="s.goal.kind === 'consistency'" class="min-h-10" @click="log(s, doneOn(s) ? null : 1)">{{ doneOn(s) ? 'Remove this day' : 'Done this day' }}</AppButton>
            <form v-else class="flex items-end gap-2" @submit.prevent="submit(s)">
              <div><label :for="`${uid}-v-${s.goal.id}`" class="mb-1 block text-[11px] text-ink-faint">Total so far</label><input :id="`${uid}-v-${s.goal.id}`" v-model="values[s.goal.id]" type="number" inputmode="decimal" step="any" class="field-input w-28!" /></div>
              <AppButton type="submit" class="min-h-10">Log</AppButton>
            </form>
          </div>
          <p v-if="error[s.goal.id]" class="mt-2 text-xs text-red-300" role="alert">{{ error[s.goal.id] }}</p>
          <button v-if="s.state !== 'achieved'" type="button" class="mt-2 min-h-8 text-xs text-ink-faint underline-offset-2 hover:text-ink hover:underline" @click="journey.setGoalDropped(s.goal.id, !s.goal.dropped)">{{ s.goal.dropped ? 'Work on it again' : 'Stop working on this goal' }}</button>
        </li>
      </ul>
    </BaseCard>

    <BaseCard title="Targets from Settings" description="Your weight, nutrition and study targets, with the first ones recorded.">
      <p v-if="!configured.length" class="text-sm text-ink-muted">No targets recorded yet.</p>
      <template v-else>
        <dl class="divide-y divide-line text-sm">
          <div v-for="c in configured" :key="c.id" class="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
            <dt class="text-ink-muted">{{ c.label }}</dt>
            <dd class="text-right tabular-nums text-ink">{{ c.current }}<span v-if="c.changed" class="block text-xs text-ink-faint">first recorded: {{ c.original }}<template v-if="c.originalAchievedOn">, reached {{ shortDate(c.originalAchievedOn) }}</template></span><span v-if="c.achievedOn" class="block text-xs text-success">reached {{ shortDate(c.achievedOn) }}</span></dd>
          </div>
        </dl>
        <p class="mt-3 text-xs text-ink-faint">First recorded on {{ shortDate(configured[0]!.originalSince) }}. Earlier targets aren’t known. <RouterLink to="/settings" class="text-accent hover:underline">Change in Settings</RouterLink></p>
      </template>
    </BaseCard>

    <GoalDialog :open="open" :goal="editing" @close="open = false" />
    <ConfirmDialog :open="!!removing" title="Delete this goal?" :description="`“${removing?.title}” and everything logged for it will be deleted.`" @close="removing = null" @confirm="removing && journey.deleteGoal(removing.id); removing = null" />
  </div>
</template>
