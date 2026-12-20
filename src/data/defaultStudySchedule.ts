import type { StudySlot } from '@/types/learning'

/**
 * Default weekly study windows, built around the working routine:
 *  - Office days (Mon, Tue, Thu): 8:00 – 9:30 PM
 *  - WFH days (Wed, Fri): 9:15 – 10:00 AM revision + 8:00 – 9:15 PM project work
 *  - Saturday: 10:30 AM – 12:30 PM deep project development
 *  - Sunday: 10:00 – 11:30 AM revision and weekly review
 * Total: 12 h per week. Editable from the Learning page.
 */
export const DEFAULT_STUDY_SLOTS: readonly StudySlot[] = [
  { id: 'slot-mon-evening', weekday: 1, start: '20:00', end: '21:30', kind: 'study', label: 'Study session' },
  { id: 'slot-tue-evening', weekday: 2, start: '20:00', end: '21:30', kind: 'study', label: 'Study session' },
  { id: 'slot-wed-morning', weekday: 3, start: '09:15', end: '10:00', kind: 'revision', label: 'Revision' },
  { id: 'slot-wed-evening', weekday: 3, start: '20:00', end: '21:15', kind: 'project', label: 'Project work' },
  { id: 'slot-thu-evening', weekday: 4, start: '20:00', end: '21:30', kind: 'study', label: 'Study session' },
  { id: 'slot-fri-morning', weekday: 5, start: '09:15', end: '10:00', kind: 'revision', label: 'Revision' },
  { id: 'slot-fri-evening', weekday: 5, start: '20:00', end: '21:15', kind: 'project', label: 'Project work' },
  { id: 'slot-sat-deep', weekday: 6, start: '10:30', end: '12:30', kind: 'project', label: 'Deep project development' },
  { id: 'slot-sun-review', weekday: 0, start: '10:00', end: '11:30', kind: 'review', label: 'Revision & weekly review' },
]

export const STUDY_SLOT_KIND_LABEL: Record<StudySlot['kind'], string> = {
  study: 'Study',
  revision: 'Revision',
  project: 'Project',
  review: 'Review',
}

export function createDefaultStudySlots(): StudySlot[] {
  return DEFAULT_STUDY_SLOTS.map((slot) => ({ ...slot }))
}
