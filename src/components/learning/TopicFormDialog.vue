<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, reactive, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { TOPIC_LIMITS, useLearningStore } from '@/stores/learning'
import type { LearningTopic, Priority, TopicInput } from '@/types/learning'
import { formatMinutes } from '@/utils/progress'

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
  const input: TopicInput = {
    ...form,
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
