<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, reactive, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { TOPIC_LIMITS, useLearningStore } from '@/stores/learning'
import type { LearningTopic, Priority, TopicInput } from '@/types/learning'
import { formatMinutes } from '@/utils/progress'
import { emptyGuideForm, formToGuide, GUIDE_LIMITS, guideToForm, type GuideForm } from '@/utils/topicGuide'

/** Add a custom topic, or edit any topic. */
const props = defineProps<{
  open: boolean
  /** The topic being edited; `null` to add a new one. */
  topic: LearningTopic | null
  defaultMonth: number
  defaultWeek: number
}>()
const emit = defineEmits<{ close: [] }>()

const learning = useLearningStore()
const { months, weeklyCapacityMinutes } = storeToRefs(learning)

const form = reactive<TopicInput>({ title: '', description: '', month: 1, week: 1, estimatedMinutes: 60, priority: 'medium' })
const error = ref<string | null>(null)
const formId = useId()
const ids = { title: useId(), description: useId(), month: useId(), week: useId(), minutes: useId(), priority: useId() }

/** New topics and custom topics get a study-guide section; roadmap topics keep their built-in guide. */
const editsGuide = computed(() => !props.topic || props.topic.isCustom)
const guideForm = reactive<GuideForm>(emptyGuideForm())
const GUIDE_FIELDS: { key: keyof GuideForm; label: string; hint: string; rows: number; required?: boolean }[] = [
  { key: 'objectives', label: 'Learning objectives', hint: 'One per line — what you will be able to do.', rows: 3, required: true },
  { key: 'concepts', label: 'Concepts to understand', hint: 'One per line.', rows: 2 },
  { key: 'resources', label: 'Resources', hint: 'One per line: “Title | https://…” or just the link. Prefer official docs.', rows: 3 },
  { key: 'exercises', label: 'Practical exercises', hint: 'One per line.', rows: 3 },
  { key: 'interviewQuestions', label: 'Interview questions', hint: 'One per line.', rows: 2 },
  { key: 'outcome', label: 'Expected outcome', hint: 'One or two sentences.', rows: 2 },
  { key: 'completionCriteria', label: 'Done when', hint: 'One per line — how you know the topic is complete.', rows: 2, required: true },
]
const guideIds = Object.fromEntries(GUIDE_FIELDS.map((f) => [f.key, useId()])) as Record<keyof GuideForm, string>

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const t = props.topic
    Object.assign(form, {
      title: t?.title ?? '',
      description: t?.description ?? '',
      month: t?.month ?? props.defaultMonth,
      week: t?.week ?? props.defaultWeek,
      estimatedMinutes: t?.estimatedMinutes ?? 60,
      priority: t?.priority ?? 'medium',
    })
    Object.assign(guideForm, guideToForm(t?.guide))
    error.value = null
  },
  { immediate: true },
)

const weekLoad = computed(() => {
  const planned = learning.plannedMinutesForWeek(Number(form.month), Number(form.week), props.topic?.id) + (Number(form.estimatedMinutes) || 0)
  return { planned, over: planned > weeklyCapacityMinutes.value }
})

const PRIORITIES: Priority[] = ['high', 'medium', 'low']

function submit(): void {
  let guide: TopicInput['guide']
  if (editsGuide.value) {
    const parsed = formToGuide(guideForm)
    if (!parsed.ok) {
      error.value = parsed.error
      return
    }
    guide = parsed.guide
    if (!guide) {
      error.value = 'Add a short study guide: at least one learning objective and one “Done when” line.'
      return
    }
  }
  const input: TopicInput = {
    ...form,
    guide,
    month: Number(form.month),
    week: Number(form.week),
    estimatedMinutes: Number(form.estimatedMinutes),
  }
  const result = props.topic ? learning.updateTopic(props.topic.id, input) : learning.addTopic(input)
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog
    :open="open"
    :title="topic ? 'Edit topic' : 'Add a custom topic'"
    :description="topic && !topic.isCustom ? 'Roadmap topic — you can adjust it, but not delete it.' : undefined"
    @close="emit('close')"
  >
    <form :id="formId" class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="submit">
      <div class="sm:col-span-2">
        <label :for="ids.title" class="mb-1.5 block text-xs font-medium text-ink-muted">Topic title</label>
        <input :id="ids.title" v-model="form.title" class="field-input" :maxlength="TOPIC_LIMITS.title" required autofocus />
      </div>
      <div class="sm:col-span-2">
        <label :for="ids.description" class="mb-1.5 block text-xs font-medium text-ink-muted">Description</label>
        <textarea
          :id="ids.description"
          v-model="form.description"
          rows="3"
          class="field-input resize-y"
          :maxlength="TOPIC_LIMITS.description"
          placeholder="What will you study or build?"
        />
      </div>
      <div>
        <label :for="ids.month" class="mb-1.5 block text-xs font-medium text-ink-muted">Month</label>
        <select :id="ids.month" v-model.number="form.month" class="field-input">
          <option v-for="m in months" :key="m.number" :value="m.number">Month {{ m.number }} · {{ m.title }}</option>
        </select>
      </div>
      <div>
        <label :for="ids.week" class="mb-1.5 block text-xs font-medium text-ink-muted">Week</label>
        <select :id="ids.week" v-model.number="form.week" class="field-input">
          <option v-for="w in 4" :key="w" :value="w">Week {{ w }}</option>
        </select>
      </div>
      <div>
        <label :for="ids.minutes" class="mb-1.5 block text-xs font-medium text-ink-muted">Estimated duration (minutes)</label>
        <input
          :id="ids.minutes"
          v-model.number="form.estimatedMinutes"
          type="number"
          inputmode="numeric"
          :min="TOPIC_LIMITS.minMinutes"
          :max="TOPIC_LIMITS.maxMinutes"
          step="15"
          class="field-input"
          required
        />
      </div>
      <div>
        <label :for="ids.priority" class="mb-1.5 block text-xs font-medium text-ink-muted">Priority</label>
        <select :id="ids.priority" v-model="form.priority" class="field-input">
          <option v-for="p in PRIORITIES" :key="p" :value="p">{{ p[0]!.toUpperCase() + p.slice(1) }}</option>
        </select>
      </div>
      <fieldset v-if="editsGuide" class="grid gap-3 rounded-lg border border-line p-3 sm:col-span-2">
        <legend class="px-1 text-xs font-medium text-ink">Study guide</legend>
        <p class="-mt-1 text-xs text-ink-faint">
          Same structure as the roadmap topics. Objectives and “Done when” are required; the rest is optional.
        </p>
        <div v-for="f in GUIDE_FIELDS" :key="f.key">
          <label :for="guideIds[f.key]" class="mb-1 block text-xs font-medium text-ink-muted">
            {{ f.label }}<span v-if="f.required" class="text-ink-faint"> · required</span>
          </label>
          <textarea
            :id="guideIds[f.key]"
            v-model="guideForm[f.key]"
            :rows="f.rows"
            class="field-input resize-y"
            :maxlength="GUIDE_LIMITS.items * (GUIDE_LIMITS.urlLength + 1)"
            :placeholder="f.hint"
            :required="f.required"
          />
        </div>
      </fieldset>
      <p v-else class="text-xs text-ink-faint sm:col-span-2">Roadmap topic — it keeps its built-in study guide.</p>
      <p class="text-xs sm:col-span-2" :class="weekLoad.over ? 'text-warning' : 'text-ink-faint'">
        Week {{ form.week }} of month {{ form.month }} would be planned at {{ formatMinutes(weekLoad.planned) }} of
        {{ formatMinutes(weeklyCapacityMinutes) }} available in your weekly schedule.
      </p>
      <p v-if="error" class="text-sm text-red-300 sm:col-span-2" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" :form="formId">{{ topic ? 'Save changes' : 'Add topic' }}</AppButton>
    </template>
  </BaseDialog>
</template>
