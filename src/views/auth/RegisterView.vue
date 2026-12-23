<script setup lang="ts">
import { MailCheck, UserPlus } from '@lucide/vue'
import { computed, ref, useId } from 'vue'
import AuthShell from '@/components/auth/AuthShell.vue'
import GoogleButton from '@/components/auth/GoogleButton.vue'
import PasswordField from '@/components/auth/PasswordField.vue'
import AppButton from '@/components/common/AppButton.vue'
import { PASSWORD_MIN, useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const name = ref('')
const email = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
const sentTo = ref<string | null>(null)
const ids = { name: useId(), email: useId() }

const strongEnough = computed(() => password.value.length >= PASSWORD_MIN && /[a-z]/i.test(password.value) && /\d/.test(password.value))

async function submit(): Promise<void> {
  if (busy.value) return
  error.value = null
  if (!name.value.trim()) return void (error.value = 'Enter your name.')
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) return void (error.value = 'Enter a valid email address.')
  if (!strongEnough.value) return void (error.value = `Use at least ${PASSWORD_MIN} characters, with letters and numbers.`)
  if (password.value !== confirm.value) return void (error.value = 'The two passwords don’t match.')
  busy.value = true
  const result = await auth.signUp({ name: name.value, email: email.value, password: password.value })
  busy.value = false
  if (!result.ok) return void (error.value = result.error)
  // Without email confirmation the session starts right away and the app reloads.
  if (result.needsConfirmation) sentTo.value = email.value.trim()
}

async function google(): Promise<void> {
  busy.value = true
  const result = await auth.signInWithGoogle()
  if (!result.ok) {
    busy.value = false
    error.value = result.error
  }
}

async function resend(): Promise<void> {
  if (!sentTo.value) return
  busy.value = true
  const result = await auth.resendConfirmation(sentTo.value)
  busy.value = false
  error.value = result.ok ? null : result.error
}
</script>

<template>
  <AuthShell v-if="sentTo" title="Check your email" :description="`We sent a confirmation link to ${sentTo}. Open it on this device to finish creating your account.`">
    <div class="flex items-start gap-3 rounded-md border border-line bg-surface-2 px-3 py-2.5 text-xs text-ink-muted">
      <MailCheck class="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
      <span>Nothing in Preview mode is changed. After you confirm, you can choose whether to copy this device’s data into your account.</span>
    </div>
    <p v-if="error" class="mt-3 text-xs text-red-300" role="alert">{{ error }}</p>
    <AppButton class="mt-4 w-full" :disabled="busy" @click="resend">{{ busy ? 'Sending…' : 'Resend the email' }}</AppButton>
    <template #footer><RouterLink :to="{ name: 'login' }" class="text-accent hover:underline">Back to sign in</RouterLink></template>
  </AuthShell>

  <AuthShell v-else title="Create your account" description="Sync your 120-day progress across devices.">
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <div>
        <label :for="ids.name" class="mb-1.5 block text-xs font-medium text-ink-muted">Name</label>
        <input :id="ids.name" v-model="name" type="text" autocomplete="name" maxlength="60" class="field-input" required />
      </div>
      <div>
        <label :for="ids.email" class="mb-1.5 block text-xs font-medium text-ink-muted">Email</label>
        <input :id="ids.email" v-model="email" type="email" autocomplete="email" inputmode="email" class="field-input" required />
      </div>
      <PasswordField v-model="password" autocomplete="new-password" :hint="`At least ${PASSWORD_MIN} characters, with letters and numbers.`" :invalid="!!password && !strongEnough" />
      <PasswordField v-model="confirm" label="Confirm password" autocomplete="new-password" :invalid="!!confirm && confirm !== password" />
      <p v-if="error" class="text-xs text-red-300" role="alert">{{ error }}</p>
      <AppButton type="submit" variant="primary" class="h-11 w-full sm:h-10" :disabled="busy || !auth.configured">
        <UserPlus /> {{ busy ? 'Creating account…' : 'Create account' }}
      </AppButton>
    </form>
    <div class="my-4 flex items-center gap-3 text-[11px] text-ink-faint"><span class="h-px flex-1 bg-line" />or<span class="h-px flex-1 bg-line" /></div>
    <GoogleButton :busy="busy || !auth.configured" @click="google" />
    <template #footer>Already have an account? <RouterLink :to="{ name: 'login' }" class="text-accent hover:underline">Sign in</RouterLink></template>
  </AuthShell>
</template>
