/**
 * Builds the "Today's schedule" checklist for any date from the weekly
 * routine: office vs. WFH days, the workout plan, the day's planned meals and
 * the (editable) study slots.
 */
import type { ScheduleTemplate } from '@/types/dashboard'
import type { DayFitnessPlan } from '@/types/fitness'
import type { StudySlot } from '@/types/learning'
import type { PlannedMeal } from '@/types/nutrition'
import { toMinutes } from '@/utils/date'

/** Monday, Tuesday, Thursday. */
export const OFFICE_DAYS: readonly number[] = [1, 2, 4]
/** Wednesday, Friday. */
export const WFH_DAYS: readonly number[] = [3, 5]

export const ROUTINE = {
  wake: '06:00',
  gymStart: '06:30',
  /** 2–2.5 h including travel. */
  gymEnd: '08:30',
  recovery: '07:00',
  workStart: '10:00',
  workEnd: '19:00',
  sleep: '23:00',
} as const

export interface RoutineOptions {
  fitness: DayFitnessPlan
  meals: readonly Pick<PlannedMeal, 'slotId' | 'label' | 'time' | 'name' | 'optional'>[]
  studySlots: readonly StudySlot[]
}

export function buildDailySchedule(date: Date, { fitness, meals, studySlots }: RoutineOptions): ScheduleTemplate[] {
  const weekday = date.getDay()
  const isOffice = OFFICE_DAYS.includes(weekday)
  const isWfh = WFH_DAYS.includes(weekday)
  const items: ScheduleTemplate[] = [{ id: 'wake', time: ROUTINE.wake, title: 'Wake up', category: 'routine' }]

  if (fitness.kind === 'workout') {
    items.push({
      id: 'gym',
      time: ROUTINE.gymStart,
      until: ROUTINE.gymEnd,
      title: 'Gym',
      detail: `${fitness.title} · incl. travel`,
      category: 'fitness',
      link: { kind: 'workout' },
    })
  } else if (fitness.kind === 'recovery') {
    items.push({ id: 'recovery', time: ROUTINE.recovery, title: fitness.title, detail: 'No gym today', category: 'fitness', link: { kind: 'recovery' } })
  }

  for (const meal of meals) {
    items.push({
      id: `meal-${meal.slotId}`,
      time: meal.time,
      title: meal.label,
      detail: meal.name,
      category: 'nutrition',
      link: { kind: 'meal', slotId: meal.slotId },
      ...(meal.optional ? { optional: true } : {}),
    })
  }

  if (isOffice || isWfh) {
    items.push(
      { id: 'work', time: ROUTINE.workStart, title: isOffice ? 'Office' : 'Work from home', category: 'work' },
      { id: 'work-end', time: ROUTINE.workEnd, title: isOffice ? 'Office ends' : 'Work ends', category: 'work' },
    )
  }

  for (const slot of studySlots) {
    if (slot.weekday !== weekday) continue
    items.push({ id: `study-${slot.id}`, time: slot.start, until: slot.end, title: slot.label, category: 'learning' })
  }

  items.push({ id: 'sleep', time: ROUTINE.sleep, title: 'Sleep', detail: '7 h before the 6 AM alarm', category: 'rest' })

  return items.sort((a, b) => toMinutes(a.time) - toMinutes(b.time))
}
