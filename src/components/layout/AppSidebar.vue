<script setup lang="ts">
import { storeToRefs } from 'pinia'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { NAV_ITEMS } from '@/router/navigation'
import { useDashboardStore } from '@/stores/dashboard'
import AppLogo from './AppLogo.vue'

const { challenge, challengeProgress } = storeToRefs(useDashboardStore())
</script>

<template>
  <aside class="fixed inset-y-0 left-0 z-30 w-60 flex-col border-r border-line bg-canvas">
    <div class="flex h-14 items-center px-5">
      <AppLogo />
    </div>

    <nav aria-label="Main" class="flex-1 overflow-y-auto px-3 py-4">
      <p class="px-2 pb-2 text-[11px] font-medium uppercase tracking-wider text-ink-faint">Workspace</p>
      <ul class="space-y-0.5">
        <li v-for="item in NAV_ITEMS" :key="item.name">
          <RouterLink
            :to="{ name: item.name }"
            class="group flex items-center gap-3 rounded-md px-2.5 py-2 text-sm text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
            exact-active-class="router-link-exact-active bg-surface-2 text-ink! font-medium"
          >
            <component :is="item.icon" class="size-4 shrink-0 text-ink-faint transition-colors group-hover:text-ink-muted group-[.router-link-exact-active]:text-accent" />
            {{ item.label }}
          </RouterLink>
        </li>
      </ul>
    </nav>

    <div class="m-3 rounded-lg border border-line bg-surface p-3.5">
      <div class="flex items-baseline justify-between">
        <p class="text-xs font-medium text-ink">{{ challenge.totalDays }}-day challenge</p>
        <p class="text-xs tabular-nums text-ink-faint">{{ challengeProgress.percent }}%</p>
      </div>
      <p class="mt-1 text-xs text-ink-muted">
        Day <span class="tabular-nums text-ink">{{ challenge.currentDay }}</span> of {{ challenge.totalDays }}
      </p>
      <ProgressBar class="mt-3" :value="challengeProgress.percent" label="Challenge progress" />
    </div>
  </aside>
</template>
