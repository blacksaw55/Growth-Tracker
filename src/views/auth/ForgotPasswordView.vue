<script setup lang="ts">
import { ref, useId } from 'vue'
import AuthShell from '@/components/auth/AuthShell.vue'
import AppButton from '@/components/common/AppButton.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const email = ref('')
const busy = ref(false)
const sent = ref(false)
const error = ref<string | null>(null)
const emailId = useId()

async function submit(): Promise<void> {
  if (busy.value) return
  error.value = null
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) return void (error.value = 'Enter a valid email address.')
  busy.value = true
  const result = await auth.sendPasswordReset(email.value)
  busy.value = false
  // The same message whether or not the email has an account (doesn't reveal who is registered).
  if (result.ok) sent.value = true
  else error.value = result.error
}
</script>

<template>
  <AuthShell title="Reset your password" :description="sent ? 'If an account exists for that email, a reset link is on its way. Open it on this device.' : 'We’ll email you a link to choose a new password.'">
    <form v-if="!sent" class="space-y-4" novalidate @submit.prevent="submit">
      <div>
        <label :for="emailId" class="mb-1.5 block text-xs font-medium text-ink-muted">Email</label>
        <input :id="emailId" v-model="email" type="email" autocomplete="email" inputmode="email" class="field-input" required />
      </div>
      <p v-if="error" class="text-xs text-red-300" role="alert">{{ error }}</p>
      <AppButton type="submit" variant="primary" class="h-11 w-full sm:h-10" :disabled="busy || !auth.configured">{{ busy ? 'Sending…' : 'Send reset link' }}</AppButton>
    </form>
    <template #footer><RouterLink :to="{ name: 'login' }" class="text-accent hover:underline">Back to sign in</RouterLink></template>
  </AuthShell>
</template>
