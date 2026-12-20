/**
 * Builds the "Today's schedule" checklist for any date from the weekly routine:
 * office vs. WFH days, the gym plan and the (editable) study slots.
 */
import type { ScheduleTemplate } from '@/types/dashboard'
import type { StudySlot } from '@/types/learning'
import { toMinutes } from '@/utils/date'

/** Monday, Tuesday, Thursday. */
export const OFFICE_DAYS: readonly number[] = [1, 2, 4]
/** Wednesday, Friday. */
export const WFH_DAYS: readonly number[] = [3, 5]
/** Default gym plan: Monday, Tuesday, Thursday, Saturday. */
export const DEFAULT_WORKOUT_DAYS: readonly number[] = [1, 2, 4, 6]

export interface RoutineOptions {
  workoutDays: readonly number[]
  studySlots: readonly StudySlot[]
}

export function buildDailySchedule(date: Date, { workoutDays, studySlots }: RoutineOptions): ScheduleTemplate[] {
  const weekday = date.getDay()
  const isOffice = OFFICE_DAYS.includes(weekday)
  const isWfh = WFH_DAYS.includes(weekday)
  const items: ScheduleTemplate[] = [{ id: 'wake', time: '06:00', title: 'Wake up', category: 'routine' }]

  if (workoutDays.includes(weekday)) {
    items.push({ id: 'gym', time: '06:15', title: 'Gym', category: 'fitness' })
  }

  items.push({
    id: 'breakfast',
    time: '08:30',
    title: 'Breakfast',
    category: 'nutrition',
    link: { kind: 'meal', mealId: 'meal-breakfast' },
  })

  if (isOffice || isWfh) {
    items.push({ id: 'work', time: '10:00', title: isOffice ? 'Office' : 'Work from home', category: 'work' })
  }

  items.push(
    { id: 'lunch', time: '13:00', title: 'Lunch', category: 'nutrition', link: { kind: 'meal', mealId: 'meal-lunch' } },
    {
      id: 'snack',
      time: '17:00',
      title: 'Evening snack',
      category: 'nutrition',
      link: { kind: 'meal', mealId: 'meal-evening-snack' },
    },
  )

  if (isOffice || isWfh) {
    items.push({ id: 'work-end', time: '19:00', title: isOffice ? 'Office ends' : 'Work ends', category: 'work' })
  }

  items.push({
    id: 'dinner',
    time: '19:30',
    title: 'Dinner',
    category: 'nutrition',
    link: { kind: 'meal', mealId: 'meal-dinner' },
  })

  for (const slot of studySlots) {
    if (slot.weekday !== weekday) continue
    items.push({ id: `study-${slot.id}`, time: slot.start, until: slot.end, title: slot.label, category: 'learning' })
  }

  items.push({ id: 'sleep', time: '23:00', title: 'Sleep', category: 'rest' })

  return items.sort((a, b) => toMinutes(a.time) - toMinutes(b.time))
}
