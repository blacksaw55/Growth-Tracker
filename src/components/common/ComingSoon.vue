<script setup lang="ts">
import type { Component } from 'vue'
import { ArrowLeft, Construction } from '@lucide/vue'
import AppBadge from './AppBadge.vue'
import PageHeader from './PageHeader.vue'

/** Placeholder page for sections that arrive in a later stage. */
defineProps<{
  title: string
  description: string
  icon: Component
  plannedFeatures: string[]
}>()
</script>

<template>
  <div class="space-y-6">
    <PageHeader :title="title" :description="description">
      <AppBadge tone="warning"><Construction />Planned for a later stage</AppBadge>
    </PageHeader>

    <section class="rounded-xl border border-dashed border-line-strong bg-surface/60 p-6 sm:p-10">
      <div class="mx-auto flex max-w-lg flex-col items-center text-center">
        <span class="flex size-11 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink-muted">
          <component :is="icon" class="size-5" />
        </span>
        <h2 class="mt-4 text-base font-medium text-ink">This section is not built yet</h2>
        <p class="mt-1 text-sm text-ink-muted">
          This page is coming in a later stage. Here is what it will include:
        </p>

        <ul class="mt-5 w-full space-y-2 text-left">
          <li
            v-for="feature in plannedFeatures"
            :key="feature"
            class="flex items-start gap-2.5 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink-muted"
          >
            <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent/70" aria-hidden="true" />
            {{ feature }}
          </li>
        </ul>

        <RouterLink
          :to="{ name: 'dashboard' }"
          class="mt-6 inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:border-ink-faint hover:bg-surface-3"
        >
          <ArrowLeft class="size-4" />
          Back to dashboard
        </RouterLink>
      </div>
    </section>
  </div>
</template>
