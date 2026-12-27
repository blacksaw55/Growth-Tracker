<script setup lang="ts">
/** Numbers for a period next to the one before. Better/worse is always written out, never colour alone. */
export interface Metric {
  label: string
  now: string
  before?: string
  /** Signed difference as text ("+2 h"), when both sides can be compared. */
  change?: string
  better?: boolean
}
defineProps<{ caption: string; nowLabel: string; beforeLabel: string | null; metrics: Metric[] }>()
</script>

<template>
  <div class="overflow-x-auto rounded-lg border border-line" tabindex="0" role="region" :aria-label="caption">
    <table class="w-full text-left text-xs tabular-nums">
      <caption class="sr-only">{{ caption }}</caption>
      <thead class="bg-surface-2/60 text-[11px] text-ink-muted">
        <tr>
          <th scope="col" class="px-3 py-1.5 font-medium"><span class="sr-only">Measure</span></th>
          <th scope="col" class="px-2 py-1.5 text-right font-medium">{{ nowLabel }}</th>
          <template v-if="beforeLabel">
            <th scope="col" class="px-2 py-1.5 text-right font-medium">{{ beforeLabel }}</th>
            <th scope="col" class="px-3 py-1.5 text-right font-medium">Change</th>
          </template>
        </tr>
      </thead>
      <tbody class="divide-y divide-line">
        <tr v-for="m in metrics" :key="m.label">
          <th scope="row" class="px-3 py-2 font-normal text-ink-muted">{{ m.label }}</th>
          <td class="px-2 py-2 text-right text-ink">{{ m.now }}</td>
          <template v-if="beforeLabel">
            <td class="px-2 py-2 text-right text-ink-muted">{{ m.before ?? '—' }}</td>
            <td class="px-3 py-2 text-right" :class="m.better === undefined ? 'text-ink-muted' : m.better ? 'text-success' : 'text-warning'">{{ m.change ?? '—' }}</td>
          </template>
        </tr>
      </tbody>
    </table>
  </div>
</template>
