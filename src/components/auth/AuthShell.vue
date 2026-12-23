<script setup lang="ts">
import { TrendingUp } from '@lucide/vue'

/** Centered card for the sign-in screens, in the app's dark style. */
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <div class="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center sm:py-16">
    <div class="w-full max-w-sm">
      <RouterLink :to="{ name: 'dashboard' }" class="mb-8 flex items-center justify-center gap-2.5" aria-label="My Growth Tracker">
        <span class="flex size-8 items-center justify-center rounded-lg bg-accent text-white">
          <TrendingUp class="size-4" :stroke-width="2.5" />
        </span>
        <span class="text-base font-semibold tracking-tight text-ink">Growth Tracker</span>
      </RouterLink>
      <main class="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6">
        <h1 class="text-lg font-semibold text-ink">{{ title }}</h1>
        <p v-if="description" class="mt-1 text-sm text-ink-muted">{{ description }}</p>
        <div class="mt-5">
          <slot />
        </div>
      </main>
      <div class="mt-5 text-center text-xs text-ink-faint">
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>
