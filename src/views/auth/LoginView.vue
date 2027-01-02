<script setup lang="ts">
import { LogIn } from '@lucide/vue'
import { ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import GoogleButton from '@/components/auth/GoogleButton.vue'
import PasswordField from '@/components/auth/PasswordField.vue'
import AppButton from '@/components/common/AppButton.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
const info = ref<string | null>(auth.notice)
const unconfirmed = ref(false)
const emailId = useId()

async function submit(): Promise<void> {
  if (busy.value) return
  error.value = null
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) return void (error.value = 'Enter a valid email address.')
  if (!password.value) return void (error.value = 'Enter your password.')
  busy.value = true
  const result = await auth.signIn(email.value, password.value)
  // On success the app reloads into your account.
  if (!result.ok) {
    busy.value = false
    error.value = result.error
    unconfirmed.value = /confirm your email/i.test(result.error)
  }
}

async function google(): Promise<void> {
  if (busy.value) return
  busy.value = true
  const result = await auth.signInWithGoogle()
  if (!result.ok) {
    busy.value = false
    error.value = result.error
  }
}

function continueInPreview(): void {
  auth.choosePreview()
  void router.push({ name: 'dashboard' })
}

async function resend(): Promise<void> {
  busy.value = true
  const result = await auth.resendConfirmation(email.value)
  busy.value = false
  info.value = result.ok ? 'Confirmation email sent. Open the link in it, then sign in.' : null
  error.value = result.ok ? null : result.error
}
</script>

<template>
  <AuthShell title="Sign in" description="Your tracker, synced across your laptop and phone.">
    <p v-if="!auth.configured" class="mb-4 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning" role="status">
      Accounts aren’t set up for this copy of the app yet. You can keep using Preview mode.
    </p>
    <p v-if="info" class="mb-4 rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-ink-muted" role="status">{{ info }}</p>
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <div>
        <label :for="emailId" class="mb-1.5 block text-xs font-medium text-ink-muted">Email</label>
        <input :id="emailId" v-model="email" type="email" autocomplete="email" inputmode="email" class="field-input" required />
      </div>
      <PasswordField v-model="password" />
      <p v-if="error" class="text-xs text-red-300" role="alert">{{ error }}</p>
      <AppButton v-if="unconfirmed" size="sm" variant="ghost" :disabled="busy" @click="resend">Resend confirmation email</AppButton>
      <AppButton type="submit" variant="primary" class="h-11 w-full sm:h-10" :disabled="busy || !auth.configured">
        <LogIn /> {{ busy ? 'Signing in…' : 'Sign in' }}
      </AppButton>
    </form>
    <div class="my-4 flex items-center gap-3 text-[11px] text-ink-faint"><span class="h-px flex-1 bg-line" />or<span class="h-px flex-1 bg-line" /></div>
    <GoogleButton :busy="busy || !auth.configured" @click="google" />
    <p class="mt-4 text-center text-xs">
      <RouterLink :to="{ name: 'forgot-password' }" class="text-ink-muted hover:text-ink">Forgot your password?</RouterLink>
    </p>
    <template #footer>
      New here? <RouterLink :to="{ name: 'register' }" class="text-accent hover:underline">Create an account</RouterLink>
      <span class="mx-1.5">·</span>
      <button type="button" class="hover:text-ink-muted" @click="continueInPreview">Continue in Preview mode</button>
    </template>
  </AuthShell>
</template>
