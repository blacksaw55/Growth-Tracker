<script setup lang="ts">
import { ref, useId } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { todayISO } from '@/composables/useNow'
import { TOPIC_LIMITS, useLearningStore } from '@/stores/learning'

/** Record study time done away from the timer. */
const props = defineProps<{ topicId: string }>()
const emit = defineEmits<{ done: [] }>()

const learning = useLearningStore()
const minutes = ref<number>(30)
const date = ref(todayISO.value)
const error = ref<string | null>(null)
const minutesId = useId()
const dateId = useId()

function submit(): void {
  const result = learning.logStudyTime(props.topicId, Number(minutes.value), date.value)
  if (!result.ok) {
    error.value = result.error
    return
  }
  error.value = null
  emit('done')
}
</script>

<template>
  <form class="rounded-lg border border-line bg-surface-2/40 p-3" novalidate @submit.prevent="submit">
    <p class="mb-2.5 text-xs font-medium text-ink-muted">Record actual study time</p>
    <div class="flex flex-wrap items-end gap-2.5">
      <div class="w-28">
        <label :for="minutesId" class="mb-1 block text-[11px] text-ink-faint">Minutes</label>
        <input
          :id="minutesId"
          v-model.number="minutes"
          type="number"
          inputmode="numeric"
          min="1"
          :max="TOPIC_LIMITS.maxLoggedMinutes"
          step="5"
          class="field-input"
          required
        />
      </div>
      <div class="w-40">
        <label :for="dateId" class="mb-1 block text-[11px] text-ink-faint">Date</label>
        <input :id="dateId" v-model="date" type="date" :max="todayISO" class="field-input" required />
      </div>
      <div class="flex gap-2">
        <AppButton type="submit" variant="primary" size="sm">Save time</AppButton>
        <AppButton variant="ghost" size="sm" @click="emit('done')">Cancel</AppButton>
      </div>
    </div>
    <p v-if="error" class="mt-2 text-xs text-red-300" role="alert">{{ error }}</p>
  </form>
</template>
