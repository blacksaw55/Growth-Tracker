/**
 * Nutrition ⇄ foods, pg_food_estimates, meal_slots, meal_templates,
 * meal_template_items, weekly_meal_plan, nutrition_days, meals,
 * meal_food_logs, water_entries, nutrition_day_notes, grocery_items.
 *
 * A day's pinned meals keep their planned foods as a snapshot (planned_items),
 * and what was eaten is one meal_food_logs row per food with the nutrient
 * values copied at the time — so later edits never change past days.
 */
import type {
  DayNutrition,
  FoodCategory,
  FoodItem,
  FoodState,
  FoodUnit,
  GroceryWeek,
  LoggedFood,
  MealLog,
  MealSlot,
  MealSlotId,
  MealStatus,
  MealTemplate,
  NutritionState,
  PgEstimate,
  PlannedMeal,
  WeeklyMealPlan,
} from '@/types/nutrition'
import {
  bool,
  clock,
  compact,
  date,
  json,
  num,
  numOrNull,
  ordered,
  rec,
  str,
  strOrNull,
  ts,
  type CloudRecord,
  type Row,
  type StoreMapper,
} from '../rows'

const loggedRow = (item: LoggedFood) => ({
  item_id: item.id,
  food_key: item.foodId,
  food_name: item.name,
  unit: item.unit,
  per_amount: item.per,
  kcal: item.kcal,
  protein_g: item.proteinG,
  food_state: item.state,
  quantity: item.quantity,
  is_optional: item.optional === true,
  is_user_estimate: item.userEstimate === true,
})

const loggedFromRow = (r: Row): LoggedFood =>
  compact({
    id: str(r.item_id),
    foodId: str(r.food_key),
    name: str(r.food_name),
    unit: str(r.unit) as FoodUnit,
    per: num(r.per_amount),
    kcal: numOrNull(r.kcal),
    proteinG: numOrNull(r.protein_g),
    state: str(r.food_state, 'ready') as FoodState,
    quantity: num(r.quantity),
    optional: bool(r.is_optional) ? true : undefined,
    userEstimate: bool(r.is_user_estimate) ? true : undefined,
  }) as LoggedFood

export const nutritionMapper: StoreMapper<NutritionState> = {
  tables: [
    'foods',
    'pg_food_estimates',
    'meal_slots',
    'meal_templates',
    'meal_template_items',
    'weekly_meal_plan',
    'nutrition_days',
    'meals',
    'meal_food_logs',
    'water_entries',
    'nutrition_day_notes',
    'grocery_items',
  ],

  isAutomatic: (table, r) => table === 'nutrition_days' || (table === 'meals' && r.has_log !== true && !r.personal_note),

  encode: (state, ctx) => {
    const records: CloudRecord[] = []
    state.customFoods.forEach((f, i) =>
      records.push(
        rec(
          'foods',
          f.id,
          {
            food_key: f.id,
            name: f.name,
            unit: f.unit,
            per_amount: f.per,
            kcal: f.kcal,
            protein_g: f.proteinG,
            food_state: f.state,
            category: f.category,
            piece_label: f.pieceLabel ?? null,
            note: f.note ?? null,
          },
          i,
        ),
      ),
    )
    for (const [foodId, e] of Object.entries(state.pgEstimates)) {
      records.push(rec('pg_food_estimates', foodId, { food_key: foodId, kcal: e.kcal, protein_g: e.proteinG, client_updated_at: e.updatedAt }))
    }
    state.slots.forEach((s, i) =>
      records.push(rec('meal_slots', s.id, { slot_key: s.id, label: s.label, meal_time: s.time, is_optional: s.optional, is_pg: s.pg, applies_on: s.days }, i)),
    )
    const templateIds = new Set(state.templates.map((t) => t.id))
    state.templates.forEach((t, i) => {
      records.push(rec('meal_templates', t.id, { slot_key: t.slotId, name: t.name, prep: t.prep, requires_eggs: t.requiresEggs, is_custom: t.isCustom }, i))
      t.items.forEach((item, j) =>
        records.push(
          rec(
            'meal_template_items',
            `${t.id}#${j}`,
            {
              template_id: ctx.idFor('meal_templates', t.id),
              template_client_id: t.id,
              food_key: item.foodId,
              quantity: item.quantity,
              is_optional: item.optional === true,
              sort_order: j,
            },
            j,
          ),
        ),
      )
    })
    for (const [weekday, plan] of Object.entries(state.weeklyPlan)) {
      for (const [slot, templateId] of Object.entries(plan)) {
        if (!templateId) continue
        records.push(
          rec('weekly_meal_plan', `${weekday}|${slot}`, {
            weekday: Number(weekday),
            slot_key: slot,
            template_id: templateIds.has(templateId) ? ctx.idFor('meal_templates', templateId) : null,
            template_client_id: templateId,
          }),
        )
      }
    }

    for (const [day, d] of Object.entries(state.days)) {
      records.push(rec('nutrition_days', day, { day, is_workout_day: d.isWorkoutDay }))
      const planned = new Set(d.meals.map((m) => m.slotId))
      const mealRow = (slotId: MealSlotId, position: number, meal: PlannedMeal | null) => {
        const log = d.logs[slotId]
        return rec(
          'meals',
          `${day}|${slotId}`,
          {
            meal_date: day,
            meal_type: slotId,
            is_planned: meal !== null,
            label: meal?.label ?? null,
            scheduled_time: meal?.time ?? null,
            description: meal?.name ?? '',
            template_seed: meal?.templateId ?? null,
            is_optional: meal?.optional ?? false,
            is_pg: meal?.pg ?? false,
            prep: meal?.prep ?? null,
            planned_items: meal?.items ?? [],
            has_log: log !== undefined,
            status: log?.status ?? 'pending',
            items_edited: log !== undefined && log.items !== null,
            log_updated_at: log?.updatedAt ?? null,
            personal_note: d.mealNotes[slotId] ?? '',
          },
          position,
        )
      }
      d.meals.forEach((meal, i) => records.push(mealRow(meal.slotId, i, meal)))
      // A note (or log) for a slot that isn't planned that day is kept too.
      const extraSlots = new Set([...(Object.keys(d.mealNotes) as MealSlotId[]), ...(Object.keys(d.logs) as MealSlotId[])].filter((s) => !planned.has(s)))
      ;[...extraSlots].forEach((slotId, i) => records.push(mealRow(slotId, d.meals.length + i, null)))

      for (const [slotId, log] of Object.entries(d.logs) as [MealSlotId, MealLog][]) {
        if (!log.items) continue
        log.items.forEach((item, i) =>
          records.push(
            rec(
              'meal_food_logs',
              `${day}|${slotId}|${item.id}`,
              { log_date: day, meal_id: ctx.idFor('meals', `${day}|${slotId}`), slot_key: slotId, ...loggedRow(item) },
              i,
            ),
          ),
        )
      }
      d.extras.forEach((item, i) =>
        records.push(rec('meal_food_logs', `${day}|extra|${item.id}`, { log_date: day, meal_id: null, slot_key: null, ...loggedRow(item) }, i)),
      )
      d.water.forEach((w, i) => records.push(rec('water_entries', w.id, { log_date: day, ml: w.ml, logged_at: w.at }, i)))
      if (d.notes.digestion || d.notes.availability) {
        records.push(rec('nutrition_day_notes', day, { note_date: day, digestion: d.notes.digestion, availability: d.notes.availability }))
      }
    }

    for (const [week, g] of Object.entries(state.grocery)) {
      const foods = [...new Set([...g.purchased, ...Object.keys(g.adjustments)])]
      foods.forEach((food) =>
        records.push(
          rec(
            'grocery_items',
            `${week}|${food}`,
            { week_start: week, food_key: food, purchased: g.purchased.includes(food), adjusted_quantity: g.adjustments[food] ?? null },
            g.purchased.includes(food) ? g.purchased.indexOf(food) : g.purchased.length,
          ),
        ),
      )
    }
    return records
  },

  decode: (rows) => {
    const customFoods: FoodItem[] = ordered(rows.foods).map(
      (r) =>
        compact({
          id: str(r.client_id),
          name: str(r.name),
          unit: str(r.unit) as FoodUnit,
          per: num(r.per_amount),
          kcal: numOrNull(r.kcal),
          proteinG: numOrNull(r.protein_g),
          state: str(r.food_state, 'ready') as FoodState,
          category: str(r.category, 'other') as FoodCategory,
          pieceLabel: strOrNull(r.piece_label) ?? undefined,
          note: strOrNull(r.note) ?? undefined,
          isCustom: true,
        }) as FoodItem,
    )
    const pgEstimates: Record<string, PgEstimate> = {}
    for (const r of rows.pg_food_estimates ?? []) {
      pgEstimates[str(r.food_key)] = { kcal: numOrNull(r.kcal), proteinG: numOrNull(r.protein_g), updatedAt: ts(r.client_updated_at ?? r.updated_at) }
    }
    const slots: MealSlot[] = ordered(rows.meal_slots).map((r) => ({
      id: str(r.slot_key) as MealSlotId,
      label: str(r.label),
      time: clock(r.meal_time),
      optional: bool(r.is_optional),
      pg: bool(r.is_pg),
      days: str(r.applies_on, 'all') as MealSlot['days'],
    }))
    const itemsByTemplate = new Map<string, Row[]>()
    for (const r of ordered(rows.meal_template_items)) {
      const id = str(r.template_client_id)
      itemsByTemplate.set(id, [...(itemsByTemplate.get(id) ?? []), r])
    }
    const templates: MealTemplate[] = ordered(rows.meal_templates).map((r) => ({
      id: str(r.client_id),
      slotId: str(r.slot_key) as MealSlotId,
      name: str(r.name),
      items: (itemsByTemplate.get(str(r.client_id)) ?? []).map((i) => compact({ foodId: str(i.food_key), quantity: num(i.quantity), optional: bool(i.is_optional) ? true : undefined })),
      prep: str(r.prep),
      requiresEggs: bool(r.requires_eggs),
      isCustom: bool(r.is_custom),
    }))
    const weeklyPlan: WeeklyMealPlan = {}
    for (const r of rows.weekly_meal_plan ?? []) {
      const key = String(num(r.weekday))
      weeklyPlan[key] = { ...(weeklyPlan[key] ?? {}), [str(r.slot_key)]: str(r.template_client_id) }
    }

    const days: Record<string, DayNutrition> = {}
    for (const r of rows.nutrition_days ?? []) {
      days[date(r.day)] = { isWorkoutDay: bool(r.is_workout_day), meals: [], logs: {}, extras: [], water: [], notes: { digestion: '', availability: '' }, mealNotes: {} }
    }
    const dayOf = (iso: string) => (days[iso] ??= { isWorkoutDay: false, meals: [], logs: {}, extras: [], water: [], notes: { digestion: '', availability: '' }, mealNotes: {} })
    const logged = new Map<string, LoggedFood[]>()
    for (const r of ordered(rows.meal_food_logs)) {
      const key = `${date(r.log_date)}|${r.slot_key ?? 'extra'}`
      logged.set(key, [...(logged.get(key) ?? []), loggedFromRow(r)])
    }
    for (const r of ordered(rows.meals)) {
      const day = dayOf(date(r.meal_date))
      const slotId = str(r.meal_type) as MealSlotId
      if (bool(r.is_planned)) {
        day.meals.push({
          slotId,
          label: str(r.label),
          time: clock(r.scheduled_time),
          optional: bool(r.is_optional),
          pg: bool(r.is_pg),
          templateId: str(r.template_seed),
          name: str(r.description),
          items: json<LoggedFood[]>(r.planned_items ?? []),
          prep: str(r.prep),
        })
      }
      if (bool(r.has_log)) {
        day.logs[slotId] = {
          status: str(r.status, 'pending') as MealStatus,
          items: bool(r.items_edited) ? (logged.get(`${date(r.meal_date)}|${slotId}`) ?? []) : null,
          updatedAt: ts(r.log_updated_at ?? r.updated_at),
        }
      }
      if (str(r.personal_note)) day.mealNotes[slotId] = str(r.personal_note)
    }
    for (const [iso, day] of Object.entries(days)) {
      day.extras = logged.get(`${iso}|extra`) ?? []
    }
    for (const r of ordered(rows.water_entries)) dayOf(date(r.log_date)).water.push({ id: str(r.client_id), ml: num(r.ml), at: ts(r.logged_at) })
    for (const r of rows.nutrition_day_notes ?? []) dayOf(date(r.note_date)).notes = { digestion: str(r.digestion), availability: str(r.availability) }

    const grocery: Record<string, GroceryWeek> = {}
    for (const r of ordered(rows.grocery_items)) {
      const week = (grocery[date(r.week_start)] ??= { purchased: [], adjustments: {} })
      if (bool(r.purchased)) week.purchased.push(str(r.food_key))
      const qty = numOrNull(r.adjusted_quantity)
      if (qty !== null) week.adjustments[str(r.food_key)] = qty
    }

    return { slots, templates, weeklyPlan, customFoods, days, grocery, pgEstimates }
  },
}
