/** Preferences ⇄ public.profiles (one row per user, id = user id) and public.goal_versions (one row per goal change). */
import { PREFERENCE_DEFAULTS_V2, PREFERENCE_DEFAULTS_V3, PREFERENCE_DEFAULTS_V4 } from '@/services/persistence/migrations'
import type { GoalHistory, Preferences } from '@/types/preferences'
import { bool, date, num, numOrNull, ordered, rec, str, type StoreMapper } from '../rows'

export const PROFILE_CLIENT_ID = 'me'

export const preferencesMapper: StoreMapper<Preferences> = {
  tables: ['profiles', 'goal_versions'],
  encode: (p) => [
    rec('profiles', PROFILE_CLIENT_ID, {
      display_name: p.profileName,
      challenge_start_date: p.challengeStartDate,
      challenge_length_days: p.challengeLengthDays,
      timezone: p.timeZone,
      weekly_goal_minutes: p.weeklyGoalMinutes,
      weekly_topic_goal: p.weeklyTopicGoal,
      start_weight_kg: p.startWeightKg,
      target_weight_kg: p.targetWeightKg,
      calorie_target: p.calorieTarget,
      protein_target_g: p.proteinTargetG,
      eggs_enabled: p.eggsEnabled,
      excluded_food_keys: p.excludedFoodIds,
      grocery_include_optional: p.groceryIncludeOptional,
      water_target_ml: p.waterTargetMl,
    }),
    ...Object.entries(p.goalHistory).map(([from, g]) =>
      rec('goal_versions', from, {
        effective_from: from,
        protein_target_g: g.proteinTargetG,
        calorie_target: g.calorieTarget,
        water_target_ml: g.waterTargetMl,
        weekly_goal_minutes: g.weeklyGoalMinutes,
        weekly_topic_goal: g.weeklyTopicGoal,
        start_weight_kg: g.startWeightKg,
        target_weight_kg: g.targetWeightKg,
        challenge_start_date: g.challengeStartDate,
        challenge_length_days: g.challengeLengthDays,
      }),
    ),
  ],
  decode: (rows) => {
    const r = rows.profiles?.[0] ?? {}
    const goalHistory: GoalHistory = {}
    for (const g of ordered(rows.goal_versions)) {
      goalHistory[date(g.effective_from)] = {
        proteinTargetG: num(g.protein_target_g),
        calorieTarget: numOrNull(g.calorie_target),
        waterTargetMl: num(g.water_target_ml),
        weeklyGoalMinutes: num(g.weekly_goal_minutes),
        weeklyTopicGoal: num(g.weekly_topic_goal),
        startWeightKg: num(g.start_weight_kg),
        targetWeightKg: num(g.target_weight_kg),
        challengeStartDate: date(g.challenge_start_date),
        challengeLengthDays: num(g.challenge_length_days),
      }
    }
    // A brand-new profile has nulls until the account is initialised; fall back to the defaults.
    return {
      profileName: str(r.display_name, 'Parakh'),
      challengeStartDate: r.challenge_start_date ? date(r.challenge_start_date) : new Date().toISOString().slice(0, 10),
      challengeLengthDays: num(r.challenge_length_days, 120),
      startWeightKg: num(r.start_weight_kg, 71),
      targetWeightKg: num(r.target_weight_kg, 75),
      calorieTarget: numOrNull(r.calorie_target),
      proteinTargetG: num(r.protein_target_g, PREFERENCE_DEFAULTS_V3.proteinTargetG),
      timeZone: str(r.timezone, PREFERENCE_DEFAULTS_V2.timeZone),
      weeklyGoalMinutes: num(r.weekly_goal_minutes, PREFERENCE_DEFAULTS_V2.weeklyGoalMinutes),
      weeklyTopicGoal: num(r.weekly_topic_goal, PREFERENCE_DEFAULTS_V2.weeklyTopicGoal),
      eggsEnabled: bool(r.eggs_enabled),
      excludedFoodIds: Array.isArray(r.excluded_food_keys) ? r.excluded_food_keys.map(String) : [],
      groceryIncludeOptional: r.grocery_include_optional === undefined || r.grocery_include_optional === null ? true : bool(r.grocery_include_optional),
      waterTargetMl: num(r.water_target_ml, PREFERENCE_DEFAULTS_V4.waterTargetMl),
      goalHistory,
    }
  },
}
