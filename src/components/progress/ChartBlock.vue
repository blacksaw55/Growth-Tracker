<script setup lang="ts">
import { useId } from 'vue'
/** A titled chart with its legend and the same numbers as a table (for screen readers, and anyone who prefers it). */
defineProps<{
  title: string
  legend?: { label: string; color?: string; dashed?: boolean }[]
  columns: string[]
  rows: string[][]
  empty?: string
}>()
const id = useId()
</script>

<template>
  <section class="min-w-0" :aria-labelledby="id">
    <div class="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h3 :id="id" class="text-xs font-medium text-ink-muted">{{ title }}</h3>
      <ul v-if="legend && !empty" class="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted">
        <li v-for="l in legend" :key="l.label" class="flex items-center gap-1.5">
          <span v-if="l.dashed" class="w-4 border-t-2 border-dashed border-ink-muted" aria-hidden="true" />
          <span v-else class="size-2 rounded-sm" :style="{ backgroundColor: l.color }" aria-hidden="true" />
          {{ l.label }}
        </li>
      </ul>
    </div>
    <p v-if="empty" class="rounded-lg border border-dashed border-line-strong px-3 py-8 text-center text-xs text-ink-faint">{{ empty }}</p>
    <template v-else>
      <slot />
      <details class="mt-2 text-xs">
        <summary class="inline-block cursor-pointer rounded py-1 text-ink-faint hover:text-ink-muted">Show numbers</summary>
        <div class="mt-1 max-h-64 overflow-auto rounded-lg border border-line" tabindex="0" role="region" :aria-label="`${title}, as a table`">
          <table class="w-full text-left tabular-nums">
            <thead class="sticky top-0 bg-surface-2 text-[11px] text-ink-muted">
              <tr><th v-for="c in columns" :key="c" scope="col" class="px-3 py-1.5 font-medium">{{ c }}</th></tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="(row, i) in rows" :key="i">
                <td v-for="(cell, j) in row" :key="j" class="px-3 py-1.5" :class="j ? 'text-ink' : 'text-ink-muted'">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
  </section>
</template>
