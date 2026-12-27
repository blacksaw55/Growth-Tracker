/**
 * What a report may see. The private records are taken out here, before
 * anything is worked out from them, so no section (achievements, observations,
 * comparisons, goals) can mention something that wasn't switched on.
 */
import type { ChallengeGoal } from '@/types/journey'
import type { JourneyContext } from './context'

export interface PrivateParts { reflections: boolean; notes: boolean; measurements: boolean; photos: boolean }
/** Everything private is off until you turn it on. */
export const NO_PRIVATE_PARTS: Readonly<PrivateParts> = Object.freeze({ reflections: false, notes: false, measurements: false, photos: false })

/** A goal about your body is as private as the measurement, also when you log its number yourself. */
export const isBodyGoal = (g: ChallengeGoal): boolean => g.measure === 'measurement' || g.area === 'body'

/** The same records without the parts that weren't chosen. The originals are never changed. */
export function forReport(ctx: JourneyContext, include: PrivateParts): JourneyContext {
  const { journey } = ctx
  const note = (text: string) => (include.notes ? text : '')
  return {
    ...ctx,
    days: include.notes ? ctx.days : ctx.days.map((d) => (d.notes.length ? { ...d, notes: [] } : d)),
    journey: {
      goals: journey.goals.filter((g) => include.measurements || !isBodyGoal(g)).map((g) => ({ ...g, description: note(g.description), notes: note(g.notes) })),
      measurements: include.measurements ? journey.measurements.map((m) => ({ ...m, notes: note(m.notes), conditions: note(m.conditions) })) : [],
      photos: include.photos ? journey.photos.map((p) => ({ ...p, caption: note(p.caption), notes: note(p.notes), measurementId: include.measurements ? p.measurementId : null })) : [],
      reflections: include.reflections ? journey.reflections : [],
      // Whether a milestone was reviewed is a plain fact; what you wrote is not. A saved snapshot can name private goals.
      reviews: journey.reviews.map((r) => ({ ...r, answers: include.reflections ? r.answers : {}, snapshot: null })),
    },
  }
}
