<script setup lang="ts">
import { CalendarDays } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useGreeting } from '@/composables/useGreeting'
import { useDashboardStore } from '@/stores/dashboard'
import SyncStatus from '@/components/common/SyncStatus.vue'
import AppLogo from './AppLogo.vue'

const route = useRoute()
const { longDate, shortDate } = useGreeting()
const { profile } = storeToRefs(useDashboardStore())

const pageTitle = computed(() => route.meta.title)
const initials = computed(() => profile.value.name.slice(0, 1).toUpperCase())
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-line bg-canvas/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
    <div class="mx-auto flex h-14 w-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
      <div class="flex min-w-0 items-center gap-3">
        <div class="lg:hidden"><AppLogo /></div>
        <p class="hidden truncate text-sm font-medium text-ink lg:block">{{ pageTitle }}</p>
      </div>

      <div class="flex items-center gap-2 sm:gap-3">
        <SyncStatus />
        <p class="flex items-center gap-2 text-xs text-ink-muted sm:text-sm">
          <CalendarDays class="size-4 text-ink-faint" aria-hidden="true" />
          <time class="hidden md:inline">{{ longDate }}</time>
          <time class="md:hidden">{{ shortDate }}</time>
        </p>

        <span class="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />

        <RouterLink
          :to="{ name: 'settings' }"
          class="flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-0.5 transition-colors hover:bg-surface-2 sm:pr-3"
          :aria-label="`Profile settings for ${profile.name}`"
        >
          <span
            class="flex size-7 items-center justify-center rounded-full border border-line-strong bg-surface-3 text-xs font-semibold text-ink"
          >
            {{ initials }}
          </span>
          <span class="hidden text-sm text-ink sm:inline">{{ profile.name }}</span>
        </RouterLink>
      </div>
    </div>
  </header>
</template>
