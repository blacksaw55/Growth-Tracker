<script setup lang="ts">
import { computed } from 'vue'
import { buttonClass, type ButtonSize, type ButtonVariant } from './button'

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant
    size?: ButtonSize
    type?: 'button' | 'submit' | 'reset'
  }>(),
  { variant: 'secondary', size: 'md', type: 'button' },
)

const classes = computed(() => buttonClass(props.variant, props.size))
</script>

<template>
  <button :type="type" :class="classes">
    <slot />
  </button>
</template>
