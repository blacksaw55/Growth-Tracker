<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import { friendlyAuthError, useAuthStore } from '@/stores/auth'

/**
 * Landing page for email confirmation and Google sign-in links. supabase-js
 * exchanges the one-time code (PKCE) while the app starts; this page then
 * continues — or explains what went wrong.
 */
const auth = useAuthStore()
const router = useRouter()
const params = new URLSearchParams(window.location.search)
const hash = new URLSearchParams(window.location.hash.slice(1))
const error = ref<string | null>(params.get('error_description') ?? hash.get('error_description'))

onMounted(async () => {
  await auth.whenReady()
  if (error.value) {
    error.value = friendlyAuthError({ message: error.value })
    return
  }
  if (auth.user) await router.replace(auth.needsSetup ? { name: 'welcome' } : { name: 'dashboard' })
  else error.value = 'This link has expired or was already used. Sign in, or request a new link.'
})
</script>

<template>
  <AuthShell :title="error ? 'Couldn’t finish signing in' : 'Signing you in…'" :description="error ?? 'One moment.'">
    <RouterLink v-if="error" :to="{ name: 'login' }" class="block text-center text-sm text-accent hover:underline">Go to sign in</RouterLink>
  </AuthShell>
</template>
