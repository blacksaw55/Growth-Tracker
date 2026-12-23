<script setup lang="ts">
import { storeToRefs } from 'pinia'
import BaseCard from '@/components/common/BaseCard.vue'
import CollapsibleSection from '@/components/common/CollapsibleSection.vue'
import { useWeightStore } from '@/stores/weight'
import WeightAverages from './WeightAverages.vue'
import WeightChart from './WeightChart.vue'
import WeightEntryForm from './WeightEntryForm.vue'
import WeightHistory from './WeightHistory.vue'
import WeightSummary from './WeightSummary.vue'

const { entries } = storeToRefs(useWeightStore())
</script>

<template>
  <div class="space-y-6">
    <BaseCard title="Weight" description="Trends use weekly averages, so daily ups and downs matter less.">
      <div class="space-y-5">
        <WeightEntryForm />
        <WeightSummary />
      </div>
    </BaseCard>
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
      <BaseCard title="Trend"><WeightChart /></BaseCard>
      <BaseCard title="Averages"><WeightAverages /></BaseCard>
    </div>
    <CollapsibleSection title="All weigh-ins" :summary="`${entries.length} recorded`" storage-key="weight-history">
      <WeightHistory />
    </CollapsibleSection>
  </div>
</template>
