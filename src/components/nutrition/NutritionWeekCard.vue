<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useNutritionStore } from '@/stores/nutrition'
import { formatWeekdayShort, parseISODate, weekDates } from '@/utils/date'
import { todayISO } from '@/composables/useNow'

/** This week's nutrition consistency from logged days only. */
const nutrition = useNutritionStore()
const { weekConsistency, goal } = storeToRefs(nutrition)

const days = computed(() =>
  weekDates(parseISODate(todayISO.value)).map((date) => {
    const summary = weekConsistency.value.days.find((d) => d.date === date)?.summary ?? null
    return { date, label: formatWeekdayShort(parseISODate(date)), summary, future: date > todayISO.value }
  }),
)
</script>

<template>
  <BaseCard
    title="This week"
    :description="weekConsistency.tracked ? `${weekConsistency.mealPercent}% of meals done · protein target hit on ${weekConsistency.proteinDays}/${weekConsistency.tracked} days` : 'No days logged yet this week'"
  >
    <ul class="grid grid-cols-7 gap-1.5 text-center">
      <li v-for="day in days" :key="day.date" class="rounded-lg border border-line px-1 py-2" :class="day.date === todayISO ? 'border-accent/40' : ''">
        <p class="text-[11px] text-ink-faint">{{ day.label }}</p>
        <template v-if="day.summary">
          <p class="mt-1 text-sm font-medium tabular-nums text-ink">{{ Math.round(day.summary.consumed.proteinG) }}<span class="text-[10px] text-ink-faint">g</span></p>
          <p class="text-[10px] tabular-nums" :class="day.summary.consumed.proteinG >= goal.proteinTargetG * 0.9 ? 'text-success' : 'text-ink-faint'">
            {{ day.summary.requiredDone }}/{{ day.summary.requiredMeals }}
          </p>
        </template>
        <p v-else class="mt-1 text-xs text-ink-faint">{{ day.future ? '' : '—' }}</p>
      </li>
    </ul>
    <p class="mt-2 text-[11px] text-ink-faint">Protein eaten (g) and meals done per day. Green = within 10% of your {{ goal.proteinTargetG }} g target. Days not opened in the app show “—”.</p>
  </BaseCard>
</template>
