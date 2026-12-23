<script setup lang="ts">
import { Apple, CalendarCheck, Dumbbell, Scale } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import PreviewModeBadge from '@/components/common/PreviewModeBadge.vue'
import FitnessTodayTab from '@/components/fitness/FitnessTodayTab.vue'
import NutritionTab from '@/components/nutrition/NutritionTab.vue'
import WeightTab from '@/components/weight/WeightTab.vue'
import WorkoutTab from '@/components/fitness/WorkoutTab.vue'
import { useFitnessStore } from '@/stores/fitness'
import { usePreferencesStore } from '@/stores/preferences'

type Tab = 'today' | 'workout' | 'nutrition' | 'weight'
const TABS = [
  { id: 'today', label: 'Today', icon: CalendarCheck },
  { id: 'workout', label: 'Workout', icon: Dumbbell },
  { id: 'nutrition', label: 'Nutrition', icon: Apple },
  { id: 'weight', label: 'Weight', icon: Scale },
] as const

const route = useRoute()
const router = useRouter()
/** The tab lives in the URL (`?tab=nutrition`) so the dashboard can link straight to it. */
const tab = computed<Tab>(() => {
  const q = route.query.tab
  return TABS.some((t) => t.id === q) ? (q as Tab) : 'today'
})
function select(id: Tab): void {
  void router.replace({ query: id === 'today' ? {} : { tab: id } })
}

function onKeydown(event: KeyboardEvent, index: number): void {
  const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
  if (!offset) return
  const next = TABS[(index + offset + TABS.length) % TABS.length]
  if (!next) return
  select(next.id)
  document.getElementById(`fitness-tab-${next.id}`)?.focus()
}

const { challenge } = storeToRefs(usePreferencesStore())
const { todayPlan } = storeToRefs(useFitnessStore())
const eyebrow = computed(() => {
  const day = challenge.value.phase === 'not-started' ? 'Challenge not started' : `Day ${challenge.value.currentDay} of ${challenge.value.totalDays}`
  return `${day} · ${todayPlan.value.kind === 'workout' ? `Gym: ${todayPlan.value.title}` : todayPlan.value.title}`
})
</script>

<template>
  <div class="space-y-5 lg:space-y-6">
    <PageHeader :eyebrow="eyebrow" title="Fitness & Diet" description="Train, eat and weigh in — the simplest way to stay consistent for 120 days.">
      <PreviewModeBadge />
    </PageHeader>

    <div
      class="sticky top-14 z-10 -mx-4 border-b border-line bg-canvas/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0"
    >
      <div class="grid grid-cols-4 gap-1 rounded-lg border border-line bg-surface p-1 lg:inline-grid lg:w-auto" role="tablist" aria-label="Fitness and diet sections">
        <button
          v-for="(t, i) in TABS"
          :id="`fitness-tab-${t.id}`"
          :key="t.id"
          type="button"
          role="tab"
          :aria-selected="tab === t.id"
          aria-controls="fitness-panel"
          :tabindex="tab === t.id ? 0 : -1"
          class="flex h-10 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors lg:px-4"
          :class="tab === t.id ? 'bg-surface-3 text-ink' : 'text-ink-muted hover:text-ink'"
          @click="select(t.id)"
          @keydown="onKeydown($event, i)"
        >
          <component :is="t.icon" class="hidden size-4 sm:block" aria-hidden="true" />
          {{ t.label }}
        </button>
      </div>
    </div>

    <div id="fitness-panel" role="tabpanel" :aria-labelledby="`fitness-tab-${tab}`">
      <FitnessTodayTab v-if="tab === 'today'" />
      <WorkoutTab v-else-if="tab === 'workout'" />
      <NutritionTab v-else-if="tab === 'nutrition'" />
      <WeightTab v-else />
    </div>
  </div>
</template>
