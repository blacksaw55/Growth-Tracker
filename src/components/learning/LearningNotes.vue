<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { TOPIC_LIMITS, useLearningStore } from '@/stores/learning'

/** Personal notes for a topic. Saves while typing (debounced) and on blur. */
const props = defineProps<{ topicId: string; notes: string }>()

const learning = useLearningStore()
const draft = ref(props.notes)
const state = ref<'idle' | 'pending' | 'saved' | 'error'>('idle')
const error = ref<string | null>(null)
const fieldId = useId()
let timer: ReturnType<typeof setTimeout> | undefined

watch(
  () => props.notes,
  (value) => {
    if (state.value !== 'pending') draft.value = value
  },
)

function save(): void {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  if (draft.value === props.notes) {
    if (state.value === 'pending') state.value = 'saved'
    return
  }
  const result = learning.setTopicNotes(props.topicId, draft.value)
  state.value = result.ok ? 'saved' : 'error'
  error.value = result.ok ? null : result.error
}

function onInput(): void {
  state.value = 'pending'
  if (timer !== undefined) clearTimeout(timer)
  timer = setTimeout(save, 700)
}

onBeforeUnmount(save)
</script>

<template>
  <div>
    <div class="mb-1.5 flex items-baseline justify-between gap-2">
      <label :for="fieldId" class="text-xs font-medium text-ink-muted">Learning notes</label>
      <span class="text-[11px] text-ink-faint" aria-live="polite">
        <template v-if="state === 'pending'">Saving…</template>
        <template v-else-if="state === 'saved'">Saved</template>
        <template v-else-if="state === 'error'"><span class="text-red-300">{{ error }}</span></template>
      </span>
    </div>
    <textarea
      :id="fieldId"
      v-model="draft"
      rows="4"
      :maxlength="TOPIC_LIMITS.notes"
      class="field-input min-h-24 resize-y leading-relaxed"
      placeholder="Key takeaways, links, code snippets, questions to revisit…"
      @input="onInput"
      @blur="save"
    />
    <p class="mt-1 text-right text-[11px] tabular-nums text-ink-faint">{{ draft.length }} / {{ TOPIC_LIMITS.notes }}</p>
  </div>
</template>
