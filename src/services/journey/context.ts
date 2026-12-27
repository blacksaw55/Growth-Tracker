/** Everything the Stage 5.2 calculations read. Pure data: the same records the rest of the Progress page uses. */
import { summarizePeriod, type AnalyticsSource, type DateRange, type DayRecord, type PeriodSummary } from '@/services/analytics'
import type { PersonalBestEvent } from '@/services/fitness'
import type { JourneyState } from '@/types/journey'
import type { GoalHistory } from '@/types/preferences'

export interface JourneyContext {
  source: AnalyticsSource
  /** The challenge so far. */
  days: DayRecord[]
  pbEvents: PersonalBestEvent[]
  goalHistory: GoalHistory
  journey: JourneyState
}

export const periodOf = (ctx: JourneyContext, range: DateRange): PeriodSummary => summarizePeriod(ctx.source, ctx.days, range, ctx.pbEvents)
/** The last day that can be counted: today, or the challenge's last day once it is over. */
export const lastDay = ({ source }: JourneyContext): string => (source.today < source.challenge.endDate ? source.today : source.challenge.endDate)
