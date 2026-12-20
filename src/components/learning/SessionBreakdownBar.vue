<script setup lang="ts">
import { SESSION_PART_LABEL } from '@/services/planner'
import type { SessionBreakdown, SessionPart } from '@/types/learning'

/** How a study block is split: concept · practical · interview · revision. */
withDefaults(defineProps<{ breakdown: SessionBreakdown; compact?: boolean }>(), { compact: false })

const PART_CLASS: Record<SessionPart, { bar: string; dot: string }> = {
  concept: { bar: 'bg-accent', dot: 'bg-accent' },
  practical: { bar: 'bg-success', dot: 'bg-success' },
  interview: { bar: 'bg-warning', dot: 'bg-warning' },
  revision: { bar: 'bg-ink-faint', dot: 'bg-ink-faint' },
}
const SHORT: Record<SessionPart, string> = { concept: 'Concept', practical: 'Coding', interview: 'Interview', revision: 'Revision' }
</script>

<template>
  <div>
    <div class="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
      <span
        v-for="p in breakdown"
        :key="p.part"
        class="h-full rounded-full opacity-80"
        :class="PART_CLASS[p.part].bar"
        :style="{ flexGrow: p.minutes }"
      />
    </div>
    <ul class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted" aria-label="Session plan">
      <li v-for="p in breakdown" :key="p.part" class="inline-flex items-center gap-1.5">
        <span class="size-1.5 rounded-full" :class="PART_CLASS[p.part].dot" aria-hidden="true" />
        <span>
          <span class="sr-only">{{ SESSION_PART_LABEL[p.part] }}:</span>
          <span aria-hidden="true">{{ compact ? SHORT[p.part] : SESSION_PART_LABEL[p.part] }}</span>
          <span class="ml-1 tabular-nums text-ink">{{ p.minutes }}m</span>
        </span>
      </li>
    </ul>
  </div>
</template>
