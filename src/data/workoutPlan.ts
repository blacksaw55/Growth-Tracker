/**
 * Default training plan: an upper/lower split on Mon, Tue, Thu and Sat.
 * 3 sets of 8–12 reps are editable starting points; no starting weights are
 * prescribed — you enter what you actually lift.
 */
import type { Exercise, ScheduleDay, WorkoutTemplate } from '@/types/fitness'

type Seed = [name: string, kind?: Exercise['kind'], durationSec?: number]

function exercises(templateId: string, seeds: Seed[]): Exercise[] {
  return seeds.map(([name, kind = 'reps', durationSec = 0], index) => ({
    id: `${templateId}-ex-${index + 1}`,
    name,
    kind,
    sets: 3,
    repMin: kind === 'reps' ? 8 : 0,
    repMax: kind === 'reps' ? 12 : 0,
    durationSec: kind === 'time' ? durationSec : 0,
    notes: '',
  }))
}

const template = (id: string, name: string, focus: string, seeds: Seed[]): WorkoutTemplate => ({
  id,
  name,
  focus,
  exercises: exercises(id, seeds),
  updatedAt: '2026-12-20T00:00:00.000Z',
})

export function createDefaultTemplates(): WorkoutTemplate[] {
  return [
    template('upper-a', 'Upper Body A', 'Chest, back, shoulders, arms', [
      ['Bench press'],
      ['Lat pulldown'],
      ['Shoulder press'],
      ['Seated cable row'],
      ['Bicep curls'],
      ['Triceps pushdown'],
    ]),
    template('lower-a', 'Lower Body A', 'Quads, hamstrings, calves, core', [
      ['Squats'],
      ['Leg press'],
      ['Leg curls'],
      ['Leg extensions'],
      ['Calf raises'],
      ['Plank', 'time', 30],
    ]),
    template('upper-b', 'Upper Body B', 'Upper chest, back, delts, arms', [
      ['Incline dumbbell press'],
      ['Chest-supported row'],
      ['Lateral raises'],
      ['Lat pulldown or assisted pull-ups'],
      ['Hammer curls'],
      ['Triceps extensions'],
    ]),
    template('lower-b', 'Lower Body B', 'Hamstrings, glutes, quads, core', [
      ['Romanian deadlift'],
      ['Leg press'],
      ['Bulgarian split squats'],
      ['Leg curls'],
      ['Calf raises'],
      ['Hanging knee raises'],
    ]),
  ]
}

export const RECOVERY_TIPS: Record<'recovery' | 'rest', string> = {
  recovery: 'Easy 30–45 min walk or light mobility. No gym today — recovery is part of the plan.',
  rest: 'Full rest. Sleep well and eat your meals; muscles grow on rest days.',
}

export function createDefaultSchedule(): ScheduleDay[] {
  const day = (weekday: number, kind: ScheduleDay['kind'], templateId: string | null, title: string): ScheduleDay => ({
    id: `day-${weekday}`,
    weekday,
    kind,
    templateId,
    title,
  })
  return [
    day(1, 'workout', 'upper-a', 'Upper Body A'),
    day(2, 'workout', 'lower-a', 'Lower Body A'),
    day(3, 'recovery', null, 'Recovery & walking'),
    day(4, 'workout', 'upper-b', 'Upper Body B'),
    day(5, 'recovery', null, 'Recovery & mobility'),
    day(6, 'workout', 'lower-b', 'Lower Body B'),
    day(0, 'rest', null, 'Rest'),
  ]
}
