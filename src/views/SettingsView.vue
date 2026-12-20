<script setup lang="ts">
import { Settings } from '@lucide/vue'
import ComingSoon from '@/components/common/ComingSoon.vue'
</script>

<template>
  <ComingSoon
    title="Settings"
    description="Profile, challenge and account preferences."
    :icon="Settings"
    :planned-features="[
      'Profile: name, time zone, start and target weight',
      'Challenge start date and length',
      'Default daily schedule and meal plan',
      'Sign-in and data sync (Supabase)',
    ]"
  />
</template>
