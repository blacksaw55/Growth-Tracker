<script setup lang="ts">
import { Trophy } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import EmptyState from '@/components/common/EmptyState.vue'
import { useFitnessStore } from '@/stores/fitness'
import { formatDayMonth, parseISODate } from '@/utils/date'

/** Best set per exercise, from finished workouts only. */
const { bests } = storeToRefs(useFitnessStore())
</script>

<template>
  <EmptyState v-if="!bests.length" :icon="Trophy" title="No personal bests yet" description="Log weights and reps in a workout — your best sets show up here." />
  <ul v-else class="grid gap-2 sm:grid-cols-2">
    <li v-for="pb in bests" :key="pb.key" class="rounded-lg border border-line bg-surface-2/40 px-3 py-2.5">
      <p class="truncate text-sm text-ink">{{ pb.name }}</p>
      <p class="mt-0.5 text-xs tabular-nums text-ink-muted">
        <template v-if="pb.kind === 'time'">{{ pb.durationSec ?? 0 }} s hold</template>
        <template v-else-if="pb.weightKg !== null">{{ pb.weightKg }} kg × {{ pb.repsAtWeight ?? '—' }}</template>
        <template v-else>{{ pb.maxReps ?? 0 }} reps</template>
        <span class="text-ink-faint"> · {{ formatDayMonth(parseISODate(pb.date)) }}</span>
      </p>
    </li>
  </ul>
</template>
