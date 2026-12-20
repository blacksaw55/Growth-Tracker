<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { computed, onMounted } from 'vue'
import PageSkeleton from '@/components/common/PageSkeleton.vue'
import { useDashboardStore } from '@/stores/dashboard'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'
import MobileNav from './MobileNav.vue'

const preferences = usePreferencesStore()
const learning = useLearningStore()
const dashboard = useDashboardStore()

const settled = (status: string) => status === 'ready' || status === 'error'
const ready = computed(() => settled(preferences.status) && settled(learning.status) && settled(dashboard.status))
const storageError = computed(() => preferences.persistError ?? learning.persistError ?? dashboard.persistError)

onMounted(async () => {
  // Preferences first: the other stores derive dates and plans from them.
  await preferences.init()
  await Promise.all([learning.init(), dashboard.init()])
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
          v-if="storageError"
          role="alert"
          class="mb-6 flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-sm text-warning"
        >
          <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{{ storageError }} Your changes work for this visit but may not be saved after a refresh.</span>
        </p>

        <PageSkeleton v-if="!ready" />
        <RouterView v-else />
      </main>
    </div>

    <MobileNav class="lg:hidden" />
  </div>
</template>
