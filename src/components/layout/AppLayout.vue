<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { computed, onMounted } from 'vue'
import PageSkeleton from '@/components/common/PageSkeleton.vue'
import AppButton from '@/components/common/AppButton.vue'
import { useAuthStore } from '@/stores/auth'
import { useSyncStore } from '@/stores/sync'
import { useDashboardStore } from '@/stores/dashboard'
import { useFitnessStore } from '@/stores/fitness'
import { useJourneyStore } from '@/stores/journey'
import { useLearningStore } from '@/stores/learning'
import { useNutritionStore } from '@/stores/nutrition'
import { usePreferencesStore } from '@/stores/preferences'
import { useRemindersStore } from '@/stores/reminders'
import { useWeightStore } from '@/stores/weight'
import AppNotices from './AppNotices.vue'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'
import MobileNav from './MobileNav.vue'

const preferences = usePreferencesStore()
const learning = useLearningStore()
const dashboard = useDashboardStore()
const fitness = useFitnessStore()
const nutrition = useNutritionStore()
const weight = useWeightStore()
const journey = useJourneyStore()
const stores = [preferences, learning, fitness, nutrition, weight, dashboard, journey]

const settled = (status: string) => status === 'ready' || status === 'error'
const ready = computed(() => stores.every((s) => settled(s.status)))
const storageError = computed(() => stores.map((s) => s.persistError).find(Boolean) ?? null)
const sync = useSyncStore()
const auth = useAuthStore()
const reload = () => window.location.reload()

onMounted(async () => {
  // An account that hasn't chosen how to start (import / fresh) must not load
  // or write anything yet — the welcome page decides first.
  if (auth.needsSetup || auth.setupError) return
  // Preferences first: the other stores derive dates and plans from them.
  await preferences.init()
  // Nutrition needs the workout schedule (gym day or not) to plan today's meals.
  await Promise.all([learning.init(), fitness.init(), weight.init(), journey.init()])
  await Promise.all([nutrition.init(), dashboard.init()])
  if (stores.every((s) => s.status === 'ready')) useRemindersStore().start()
  // Photos left waiting (offline, or the app was closed mid-upload) go up without opening the photo page.
  if (sync.mode === 'account' && journey.status === 'ready') void import('@/stores/photos').then(({ usePhotosStore }) => usePhotosStore().init()).catch(() => undefined)
})
</script>

<template>
  <a
    href="#main-content"
    class="sr-only z-50 rounded-md bg-surface-2 px-3 py-2 text-sm text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
  >
    Skip to content
  </a>

  <div class="min-h-dvh">
    <AppSidebar class="hidden lg:flex" />

    <div class="lg:pl-60">
      <AppTopbar />
      <main
        id="main-content"
        class="mx-auto w-full max-w-[1400px] px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8"
      >
        <p
          v-if="storageError && !sync.loadError"
          role="alert"
          class="mb-6 flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-sm text-warning"
        >
          <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{{ storageError }} Your changes work for this visit but may not be saved after a refresh.</span>
        </p>

        <div v-if="auth.setupError" role="alert" class="mx-auto max-w-lg rounded-xl border border-line bg-surface p-6 text-center">
          <TriangleAlert class="mx-auto size-6 text-warning" aria-hidden="true" />
          <h1 class="mt-3 text-base font-semibold text-ink">{{ auth.setupError.reason === 'auth' ? 'Please sign in again' : 'Your account couldn’t be checked' }}</h1>
          <p class="mt-1 text-sm text-ink-muted">{{ auth.setupError.message }}</p>
          <div class="mt-4 flex justify-center gap-2">
            <AppButton v-if="auth.setupError.reason === 'auth'" variant="primary" @click="auth.signOut()">Sign in again</AppButton>
            <AppButton v-else variant="primary" @click="reload">Retry</AppButton>
          </div>
        </div>
        <div v-else-if="sync.loadError" role="alert" class="mx-auto max-w-lg rounded-xl border border-line bg-surface p-6 text-center">
          <TriangleAlert class="mx-auto size-6 text-warning" aria-hidden="true" />
          <h1 class="mt-3 text-base font-semibold text-ink">Your data couldn’t be loaded</h1>
          <p class="mt-1 text-sm text-ink-muted">{{ sync.loadError }}</p>
          <AppButton variant="primary" class="mt-4" @click="reload">Retry</AppButton>
        </div>
        <PageSkeleton v-else-if="!ready" />
        <RouterView v-else />
      </main>
    </div>

    <AppNotices />
    <MobileNav class="lg:hidden" />
  </div>
</template>
