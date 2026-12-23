<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

/** Preview mode: data lives in this browser only — with a way to create an account or sign in. */
const auth = useAuthStore()
</script>

<template>
  <span v-if="auth.mode === 'preview'" class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-ink-faint" title="Preview mode: your data is saved in this browser only.">
    <span class="size-1.5 rounded-full bg-warning/80" aria-hidden="true" />
    Preview mode
    <span class="sr-only">— data is saved in this browser only</span>
    <template v-if="auth.configured">
      <span aria-hidden="true">·</span>
      <RouterLink :to="{ name: 'login' }" class="text-accent hover:underline">Sign in to sync</RouterLink>
    </template>
  </span>
</template>
