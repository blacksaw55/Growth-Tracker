<script setup lang="ts">
import { CodeXml, ExternalLink, Mic, MessagesSquare, Network } from '@lucide/vue'
import { computed } from 'vue'
import { useLearningStore } from '@/stores/learning'

/** The week's small interview drill — done in the interview slice of each session. */
const props = withDefaults(defineProps<{ month: number; week: number; compact?: boolean }>(), { compact: false })
const learning = useLearningStore()
const drill = computed(() => learning.drillForWeek(props.month, props.week))
</script>

<template>
  <div v-if="drill" class="rounded-lg border border-warning/20 bg-warning/[0.03] p-3 text-sm">
    <p class="flex items-center gap-1.5 text-xs font-medium text-warning">
      <MessagesSquare class="size-3.5" aria-hidden="true" />
      Interview drill · {{ drill.focus }}
    </p>
    <p class="mt-1 text-xs text-ink-faint">Use the interview part of each session this week — no extra time needed.</p>

    <dl class="mt-3 grid gap-3" :class="compact ? '' : 'sm:grid-cols-2'">
      <div>
        <dt class="text-xs font-medium text-ink-muted">Answer out loud</dt>
        <dd>
          <ul class="mt-1 list-disc space-y-0.5 pl-4 text-ink-muted marker:text-ink-faint">
            <li v-for="q in drill.questions" :key="q">{{ q }}</li>
          </ul>
        </dd>
      </div>
      <div class="space-y-3">
        <div>
          <dt class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><CodeXml class="size-3.5" aria-hidden="true" /> Coding problem</dt>
          <dd class="mt-1 text-ink-muted">{{ drill.codingProblem }}</dd>
        </div>
        <div>
          <dt class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><Network class="size-3.5" aria-hidden="true" /> DSA · {{ drill.dsa.topic }}</dt>
          <dd class="mt-1">
            <a :href="drill.dsa.problem.url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 text-accent hover:underline">
              {{ drill.dsa.problem.title }} <span class="text-xs text-ink-faint">· {{ drill.dsa.problem.source }}</span>
              <ExternalLink class="size-3 text-ink-faint" aria-hidden="true" /><span class="sr-only">(opens in a new tab)</span>
            </a>
          </dd>
        </div>
        <div>
          <dt class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><Mic class="size-3.5" aria-hidden="true" /> Project explanation</dt>
          <dd class="mt-1 text-ink-muted">{{ drill.projectPitch }}</dd>
        </div>
      </div>
    </dl>
  </div>
</template>
