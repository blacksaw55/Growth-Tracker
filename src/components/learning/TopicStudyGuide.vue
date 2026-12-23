<script setup lang="ts">
import { BookOpen, CircleCheck, CodeXml, ExternalLink, Flag, Lightbulb, MessagesSquare, Target } from '@lucide/vue'
import { computed } from 'vue'
import { useLearningStore } from '@/stores/learning'
import type { LearningTopic } from '@/types/learning'

/**
 * Objectives, concepts, resources, exercises, interview questions, outcome and
 * completion criteria: built in for roadmap topics, written by you for custom ones.
 */
const props = defineProps<{ topic: LearningTopic }>()
const learning = useLearningStore()
const guide = computed(() => learning.guideForTopic(props.topic))
</script>

<template>
  <div v-if="guide" class="grid gap-4 text-sm sm:grid-cols-2">
    <p v-if="topic.isCustom" class="text-xs text-ink-faint sm:col-span-2">Your study guide for this custom topic. Edit the topic to change it.</p>
    <section>
      <h4 class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><Target class="size-3.5" aria-hidden="true" /> Learning objectives</h4>
      <ul class="mt-1.5 list-disc space-y-1 pl-4 text-ink-muted marker:text-ink-faint">
        <li v-for="item in guide.objectives" :key="item">{{ item }}</li>
      </ul>
    </section>

    <section v-if="guide.concepts.length">
      <h4 class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><Lightbulb class="size-3.5" aria-hidden="true" /> Concepts to understand</h4>
      <ul class="mt-1.5 flex flex-wrap gap-1.5">
        <li v-for="item in guide.concepts" :key="item" class="rounded-md border border-line bg-surface-2/60 px-2 py-0.5 text-xs text-ink-muted">{{ item }}</li>
      </ul>
    </section>

    <section v-if="guide.resources.length" class="sm:col-span-2">
      <h4 class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><BookOpen class="size-3.5" aria-hidden="true" /> Resources</h4>
      <ul class="mt-1.5 space-y-1">
        <li v-for="link in guide.resources" :key="link.url">
          <a
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            class="group inline-flex max-w-full items-center gap-1.5 text-accent hover:underline"
          >
            <span class="truncate">{{ link.title }}</span>
            <span class="shrink-0 text-xs text-ink-faint">· {{ link.source }}</span>
            <ExternalLink class="size-3 shrink-0 text-ink-faint" aria-hidden="true" />
            <span class="sr-only">(opens in a new tab)</span>
          </a>
        </li>
      </ul>
    </section>

    <section v-if="guide.exercises.length">
      <h4 class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><CodeXml class="size-3.5" aria-hidden="true" /> Practical exercises</h4>
      <ol class="mt-1.5 list-decimal space-y-1 pl-4 text-ink-muted marker:text-ink-faint">
        <li v-for="item in guide.exercises" :key="item">{{ item }}</li>
      </ol>
    </section>

    <section v-if="guide.interviewQuestions.length">
      <h4 class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><MessagesSquare class="size-3.5" aria-hidden="true" /> Interview questions</h4>
      <ul class="mt-1.5 list-disc space-y-1 pl-4 text-ink-muted marker:text-ink-faint">
        <li v-for="item in guide.interviewQuestions" :key="item">{{ item }}</li>
      </ul>
    </section>

    <section v-if="guide.outcome">
      <h4 class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><Flag class="size-3.5" aria-hidden="true" /> Expected outcome</h4>
      <p class="mt-1.5 text-ink-muted">{{ guide.outcome }}</p>
    </section>

    <section>
      <h4 class="flex items-center gap-1.5 text-xs font-medium text-ink-muted"><CircleCheck class="size-3.5" aria-hidden="true" /> Done when</h4>
      <ul class="mt-1.5 space-y-1 text-ink-muted">
        <li v-for="item in guide.completionCriteria" :key="item" class="flex gap-2">
          <span class="mt-2 size-1 shrink-0 rounded-full bg-success" aria-hidden="true" />{{ item }}
        </li>
      </ul>
    </section>
  </div>
  <p v-else-if="!topic.isCustom && !learning.guidesReady" class="text-sm text-ink-faint" role="status">Loading the study guide…</p>
  <p v-else class="text-sm text-ink-faint">
    No study guide for this custom topic yet. Use <strong class="font-medium text-ink-muted">Edit</strong> on the topic to add
    objectives, resources, exercises, interview questions and when it counts as done.
  </p>
</template>
