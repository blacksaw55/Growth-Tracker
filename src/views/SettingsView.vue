<script setup lang="ts">
import { Target } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import PreviewModeBadge from '@/components/common/PreviewModeBadge.vue'
import NutritionTargetsDialog from '@/components/dashboard/NutritionTargetsDialog.vue'
import StudyScheduleCard from '@/components/learning/StudyScheduleCard.vue'
import ChallengeSettingsCard from '@/components/settings/ChallengeSettingsCard.vue'
import { usePreferencesStore } from '@/stores/preferences'

const { nutritionTargets } = storeToRefs(usePreferencesStore())
const editingNutrition = ref(false)
</script>

<template>
  <div class="space-y-6 lg:space-y-8">
    <PageHeader title="Settings" description="Challenge dates, daily study schedule and goals.">
      <PreviewModeBadge />
    </PageHeader>

    <ChallengeSettingsCard />

    <StudyScheduleCard />

    <BaseCard title="Nutrition targets" :description="`${nutritionTargets.calorieTarget.toLocaleString('en-IN')} kcal · ${nutritionTargets.proteinTargetG} g protein per day`">
      <template #actions>
        <AppButton size="sm" @click="editingNutrition = true"><Target /> Edit targets</AppButton>
      </template>
      <p class="text-sm text-ink-muted">Used by the dashboard’s diet card. Full diet management comes in a later stage.</p>
      <NutritionTargetsDialog :open="editingNutrition" @close="editingNutrition = false" />
    </BaseCard>

    <p class="text-xs text-ink-faint">Profile, sign-in and sync arrive with Supabase in Stage 3.</p>
  </div>
</template>
