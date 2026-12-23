<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue'
import { ref, useId } from 'vue'

/** Password input with a show / hide button. */
const model = defineModel<string>({ required: true })
withDefaults(defineProps<{ label?: string; autocomplete?: string; hint?: string; invalid?: boolean }>(), {
  label: 'Password',
  autocomplete: 'current-password',
  hint: undefined,
  invalid: false,
})
const visible = ref(false)
const id = useId()
const hintId = useId()
</script>

<template>
  <div>
    <label :for="id" class="mb-1.5 block text-xs font-medium text-ink-muted">{{ label }}</label>
    <div class="relative">
      <input
        :id="id"
        v-model="model"
        :type="visible ? 'text' : 'password'"
        :autocomplete="autocomplete"
        class="field-input pr-11"
        :aria-invalid="invalid || undefined"
        :aria-describedby="hint ? hintId : undefined"
        required
      />
      <button
        type="button"
        class="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-ink-faint hover:text-ink"
        :aria-label="visible ? 'Hide password' : 'Show password'"
        :aria-pressed="visible"
        @click="visible = !visible"
      >
        <EyeOff v-if="visible" class="size-4" />
        <Eye v-else class="size-4" />
      </button>
    </div>
    <p v-if="hint" :id="hintId" class="mt-1 text-[11px] text-ink-faint">{{ hint }}</p>
  </div>
</template>
