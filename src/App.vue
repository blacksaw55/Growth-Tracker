<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppLayout from '@/components/layout/AppLayout.vue'
import StorageRecovery from '@/components/layout/StorageRecovery.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
// Sign-in is resolved, and the first navigation settled, before any data store loads.
const routerReady = ref(false)
void auth.init()
void useRouter()
  .isReady()
  .then(() => (routerReady.value = true))
</script>

<template>
  <StorageRecovery v-if="auth.storageError" :message="auth.storageError" />
  <div v-else-if="!auth.ready || !routerReady" class="flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
    <span class="flex items-center gap-2 text-sm text-ink-faint">
      <span class="size-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true" />
      Loading your tracker…
    </span>
  </div>
  <RouterView v-else-if="route.meta.bare" />
  <AppLayout v-else />
</template>
