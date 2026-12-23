<script setup lang="ts">
import { ChevronDown, History, Pencil, Trash2 } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { formatSet, setHasData } from '@/services/fitness'
import { useFitnessStore } from '@/stores/fitness'
import type { WorkoutSession } from '@/types/fitness'
import { formatShortDate, parseISODate } from '@/utils/date'
import { formatDuration } from '@/utils/progress'
import SessionEditor from './SessionEditor.vue'

/** Finished workouts, newest first. Each can be opened, edited or deleted. */
const fitness = useFitnessStore()
const { history } = storeToRefs(fitness)

const PAGE = 10
const shown = ref(PAGE)
const visible = computed(() => history.value.slice(0, shown.value))
const expanded = ref<string | null>(null)

const editingId = ref<string | null>(null)
const editing = computed(() => (editingId.value ? (history.value.find((s) => s.id === editingId.value) ?? null) : null))
const durationMinutes = ref(0)
const durationError = ref<string | null>(null)
const deleting = ref<WorkoutSession | null>(null)

function openEdit(session: WorkoutSession): void {
  editingId.value = session.id
  durationMinutes.value = Math.max(1, Math.round(session.activeMs / 60000))
  durationError.value = null
}

function saveDuration(): void {
  if (!editing.value) return
  const result = fitness.setSessionDuration(editing.value.id, Number(durationMinutes.value))
  durationError.value = result.ok ? null : result.error
}

function confirmDelete(): void {
  if (deleting.value) fitness.deleteSession(deleting.value.id)
  deleting.value = null
}

const setsDone = (s: WorkoutSession) => s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0)
</script>

<template>
  <div>
    <EmptyState v-if="!history.length" :icon="History" title="No workouts logged yet" description="Finished workouts appear here with every set you recorded." />
    <ul v-else class="space-y-2">
      <li v-for="session in visible" :key="session.id" class="rounded-lg border border-line bg-surface-2/40">
        <button
          type="button"
          class="flex w-full items-center gap-3 px-3 py-3 text-left"
          :aria-expanded="expanded === session.id"
          @click="expanded = expanded === session.id ? null : session.id"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium text-ink">{{ session.title }}</span>
            <span class="block text-xs text-ink-faint">
              {{ formatShortDate(parseISODate(session.date)) }} ·
              {{ session.quick ? 'no sets logged' : `${formatDuration(Math.round(session.activeMs / 1000))} · ${setsDone(session)} set${setsDone(session) === 1 ? '' : 's'}` }}
            </span>
          </span>
          <AppBadge v-if="session.quick" tone="neutral">Quick</AppBadge>
          <ChevronDown class="size-4 shrink-0 text-ink-faint transition-transform" :class="{ 'rotate-180': expanded === session.id }" aria-hidden="true" />
        </button>
        <div v-if="expanded === session.id" class="border-t border-line px-3 py-3">
          <ul class="space-y-1.5 text-sm">
            <li v-for="ex in session.exercises" :key="ex.id" class="flex flex-wrap justify-between gap-x-3">
              <span class="text-ink-muted">{{ ex.name }}</span>
              <span class="tabular-nums text-ink-faint">{{ ex.sets.filter(setHasData).map(formatSet).join(', ') || '—' }}</span>
            </li>
          </ul>
          <p v-if="session.notes" class="mt-2 text-xs italic text-ink-faint">“{{ session.notes }}”</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <AppButton size="sm" @click="openEdit(session)"><Pencil /> Edit</AppButton>
            <AppButton size="sm" variant="ghost" @click="deleting = session"><Trash2 /> Delete</AppButton>
          </div>
        </div>
      </li>
    </ul>
    <AppButton v-if="history.length > shown" class="mt-3" size="sm" variant="ghost" @click="shown += PAGE">Show older workouts</AppButton>

    <BaseDialog
      :open="editing !== null"
      size="lg"
      :title="editing ? `Edit ${editing.title}` : 'Edit workout'"
      :description="editing ? formatShortDate(parseISODate(editing.date)) : ''"
      @close="editingId = null"
    >
      <div v-if="editing" class="space-y-4">
        <form class="flex flex-wrap items-end gap-2" @submit.prevent="saveDuration">
          <label class="block">
            <span class="mb-1.5 block text-xs font-medium text-ink-muted">Duration (minutes)</span>
            <input v-model.number="durationMinutes" type="number" inputmode="numeric" min="1" max="240" class="field-input w-32" />
          </label>
          <AppButton type="submit" size="sm">Save duration</AppButton>
          <p v-if="durationError" class="w-full text-xs text-red-300" role="alert">{{ durationError }}</p>
        </form>
        <SessionEditor :session="editing" />
      </div>
      <template #footer>
        <AppButton variant="primary" @click="editingId = null">Done</AppButton>
      </template>
    </BaseDialog>
    <ConfirmDialog
      :open="deleting !== null"
      title="Delete this workout?"
      description="The workout and all its sets will be removed from history and personal bests. This can’t be undone."
      @confirm="confirmDelete"
      @close="deleting = null"
    />
  </div>
</template>
