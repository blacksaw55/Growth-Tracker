<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import PasswordField from '@/components/auth/PasswordField.vue'
import AppButton from '@/components/common/AppButton.vue'
import { PASSWORD_MIN, useAuthStore } from '@/stores/auth'

/** Opened from the reset email (a short-lived recovery session) or from Settings › Change password. */
const auth = useAuthStore()
const router = useRouter()
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const done = ref(false)
const error = ref<string | null>(null)
const linkError = new URLSearchParams(window.location.search).get('error_description') ?? new URLSearchParams(window.location.hash.slice(1)).get('error_description')

const strongEnough = computed(() => password.value.length >= PASSWORD_MIN && /[a-z]/i.test(password.value) && /\d/.test(password.value))

async function submit(): Promise<void> {
  if (busy.value) return
  error.value = null
  if (!strongEnough.value) return void (error.value = `Use at least ${PASSWORD_MIN} characters, with letters and numbers.`)
  if (password.value !== confirm.value) return void (error.value = 'The two passwords don’t match.')
  busy.value = true
  const result = await auth.updatePassword(password.value)
  busy.value = false
  if (!result.ok) return void (error.value = result.error)
  done.value = true
  setTimeout(() => void router.replace({ name: 'dashboard' }), 1500)
}
</script>

<template>
  <AuthShell v-if="!auth.user" title="Reset link not valid" :description="linkError ?? 'This reset link has expired or was already used. Request a new one.'">
    <RouterLink :to="{ name: 'forgot-password' }" class="block text-center text-sm text-accent hover:underline">Send a new reset link</RouterLink>
  </AuthShell>
  <AuthShell v-else title="Choose a new password" :description="done ? 'Password updated. Taking you to your dashboard…' : `For ${auth.user.email}`">
    <form v-if="!done" class="space-y-4" novalidate @submit.prevent="submit">
      <PasswordField v-model="password" label="New password" autocomplete="new-password" :hint="`At least ${PASSWORD_MIN} characters, with letters and numbers.`" />
      <PasswordField v-model="confirm" label="Confirm new password" autocomplete="new-password" />
      <p v-if="error" class="text-xs text-red-300" role="alert">{{ error }}</p>
      <AppButton type="submit" variant="primary" class="h-11 w-full sm:h-10" :disabled="busy">{{ busy ? 'Saving…' : 'Save new password' }}</AppButton>
    </form>
  </AuthShell>
</template>
