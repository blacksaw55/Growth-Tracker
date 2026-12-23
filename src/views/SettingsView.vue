<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import PreviewModeBadge from '@/components/common/PreviewModeBadge.vue'
import WorkoutScheduleEditor from '@/components/fitness/WorkoutScheduleEditor.vue'
import StudyScheduleCard from '@/components/learning/StudyScheduleCard.vue'
import AccountCard from '@/components/settings/AccountCard.vue'
import ChallengeSettingsCard from '@/components/settings/ChallengeSettingsCard.vue'
import GoalsSettingsCard from '@/components/settings/GoalsSettingsCard.vue'
import MealTimesCard from '@/components/settings/MealTimesCard.vue'
</script>

<template>
  <div class="space-y-6 lg:space-y-8">
    <PageHeader title="Settings" description="Challenge dates, goals, workout and study schedules, and meal timings.">
      <PreviewModeBadge />
    </PageHeader>

    <AccountCard />

    <ChallengeSettingsCard />

    <GoalsSettingsCard />

    <BaseCard title="Workout schedule" description="Which days are gym, recovery or rest — and which workout. Saved as you change it.">
      <WorkoutScheduleEditor />
    </BaseCard>

    <MealTimesCard />

    <StudyScheduleCard />

  </div>
</template>
