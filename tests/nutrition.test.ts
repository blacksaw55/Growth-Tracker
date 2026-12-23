import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FOODS } from '@/data/foods'
import { createDefaultMealTemplates, createDefaultSlots, createDefaultWeeklyPlan } from '@/data/mealPlan'
import {
  buildDayMeals,
  buildGroceryList,
  emptyDay,
  itemNutrients,
  summarizeDay,
  syncDayMeals,
  toLoggedFood,
  weeklyGroceryQuantities,
  type GroceryContext,
  type PlanContext,
} from '@/services/nutrition'
import type { DayNutrition, FoodItem } from '@/types/nutrition'

const foods = new Map(FOODS.map((f) => [f.id, f]))
const food = (id: string): FoodItem => foods.get(id) as FoodItem

function ctx(overrides: Partial<PlanContext> = {}): PlanContext {
  return {
    weekday: 1,
    isWorkoutDay: true,
    slots: createDefaultSlots(),
    templates: createDefaultMealTemplates(),
    weeklyPlan: createDefaultWeeklyPlan(),
    foods,
    eggsEnabled: false,
    excludedFoodIds: [],
    ...overrides,
  }
}

function day(overrides: Partial<PlanContext> = {}): DayNutrition {
  const c = ctx(overrides)
  return emptyDay(c.isWorkoutDay, buildDayMeals(c))
}

const done = (items: null = null) => ({ status: 'done' as const, items, updatedAt: 'x' })

describe('food database & defaults', () => {
  it('has no protein powder, whey or meat, and every default meal uses known foods', () => {
    for (const f of FOODS) assert.doesNotMatch(f.name.toLowerCase(), /whey|protein powder|chicken|mutton|fish|meat/)
    for (const t of createDefaultMealTemplates()) for (const item of t.items) assert.ok(foods.has(item.foodId), `${t.id} uses ${item.foodId}`)
  })

  it('does not estimate PG dal and sabzi (unknown recipe and portion)', () => {
    assert.equal(food('pg-dal').kcal, null)
    assert.equal(food('pg-sabzi').proteinG, null)
  })

  it('only the egg breakfast needs eggs, and it is not in the default rotation', () => {
    const eggTemplates = createDefaultMealTemplates().filter((t) => t.items.some((i) => food(i.foodId).category === 'egg'))
    assert.deepEqual(eggTemplates.map((t) => t.id), ['bf-eggs'])
    for (const plan of Object.values(createDefaultWeeklyPlan())) assert.notEqual(plan.breakfast, 'bf-eggs')
  })
})

describe('nutrient maths', () => {
  it('scales per 100 g and per piece', () => {
    assert.deepEqual(itemNutrients(toLoggedFood(food('besan'), 60, 'a')), { kcal: 387 * 0.6, proteinG: 22 * 0.6 })
    assert.deepEqual(itemNutrients(toLoggedFood(food('egg'), 3, 'b')), { kcal: 216, proteinG: 6.3 * 3 })
  })

  it('reports unknown items instead of guessing', () => {
    const n = itemNutrients(toLoggedFood(food('pg-dal'), 1, 'c'))
    assert.deepEqual(n, { kcal: null, proteinG: null })
  })
})

describe('day plan', () => {
  it('gym days get the pre-workout meal; other days the optional morning snack', () => {
    const gym = buildDayMeals(ctx({ isWorkoutDay: true })).map((m) => m.slotId)
    const rest = buildDayMeals(ctx({ isWorkoutDay: false, weekday: 3 })).map((m) => m.slotId)
    assert.ok(gym.includes('pre_workout') && !gym.includes('morning_snack'))
    assert.ok(rest.includes('morning_snack') && !rest.includes('pre_workout'))
    assert.equal(buildDayMeals(ctx({ isWorkoutDay: false })).find((m) => m.slotId === 'morning_snack')?.optional, true)
  })

  it('meals are in time order and follow the weekday rotation', () => {
    const meals = buildDayMeals(ctx({ weekday: 2 }))
    assert.deepEqual(meals.map((m) => m.time), [...meals.map((m) => m.time)].sort())
    assert.equal(meals.find((m) => m.slotId === 'breakfast')?.templateId, 'bf-oats')
  })

  it('egg breakfast is used only when eggs are enabled', () => {
    const plan = createDefaultWeeklyPlan()
    plan['1'] = { ...plan['1'], breakfast: 'bf-eggs' }
    const off = buildDayMeals(ctx({ weeklyPlan: plan, eggsEnabled: false })).find((m) => m.slotId === 'breakfast')
    const on = buildDayMeals(ctx({ weeklyPlan: plan, eggsEnabled: true })).find((m) => m.slotId === 'breakfast')
    assert.notEqual(off?.templateId, 'bf-eggs')
    assert.equal(on?.templateId, 'bf-eggs')
  })

  it('a meal with an excluded food is swapped for an allowed option', () => {
    const meals = buildDayMeals(ctx({ excludedFoodIds: ['besan'] }))
    const breakfast = meals.find((m) => m.slotId === 'breakfast')
    assert.ok(breakfast && breakfast.templateId !== 'bf-besan-chilla')
    assert.ok(breakfast.items.every((i) => i.foodId !== 'besan'))
  })

  it('re-planning keeps touched meals and updates untouched ones', () => {
    const d = day()
    d.logs.breakfast = done()
    const plan = createDefaultWeeklyPlan()
    plan['1'] = { ...plan['1'], breakfast: 'bf-poha', evening_snack: 'es-chana' }
    const next = syncDayMeals(d, buildDayMeals(ctx({ weeklyPlan: plan })))
    assert.equal(next.find((m) => m.slotId === 'breakfast')?.templateId, 'bf-besan-chilla')
    assert.equal(next.find((m) => m.slotId === 'evening_snack')?.templateId, 'es-chana')
    assert.equal(syncDayMeals(d, d.meals), d.meals, 'unchanged plan returns the same array')
  })
})

describe('planned vs consumed', () => {
  it('nothing is consumed until a meal is ticked; planned leaves out optional meals and items', () => {
    const d = day()
    const s = summarizeDay(d)
    assert.equal(s.consumed.kcal, 0)
    assert.equal(s.consumed.proteinG, 0)
    const night = d.meals.find((m) => m.slotId === 'night_snack')
    assert.ok(night?.optional)
    // Planned protein from known foods for Monday ≈ 95–110 g (PG dal/sabzi not included).
    assert.ok(s.planned.proteinG > 90 && s.planned.proteinG < 115, `planned ${s.planned.proteinG}`)
    assert.ok(s.planned.unknownItems >= 3, 'PG dal and sabzi are flagged, not counted')
  })

  it('counts what was actually logged, including edited portions and extras', () => {
    const d = day()
    const breakfast = d.meals.find((m) => m.slotId === 'breakfast')!
    d.logs.breakfast = { status: 'done', items: [toLoggedFood(food('paneer'), 100, 'p')], updatedAt: 'x' }
    d.extras.push(toLoggedFood(food('banana'), 1, 'e'))
    const s = summarizeDay(d)
    assert.equal(s.consumed.proteinG, Math.round((18 + 1.3) * 10) / 10)
    assert.equal(s.consumed.kcal, 265 + 105)
    assert.ok(breakfast.items.length > 1, 'plan itself is unchanged')
  })

  it('a meal ticked as planned leaves out its optional items (dates)', () => {
    const d = day()
    d.logs.pre_workout = done()
    const s = summarizeDay(d)
    assert.equal(s.consumed.kcal, 105, 'banana only — water 0, dates optional')
  })

  it('optional meals never lower the completion percentage', () => {
    const d = day()
    for (const m of d.meals) if (!m.optional) d.logs[m.slotId] = done()
    assert.equal(summarizeDay(d).completionPercent, 100)
    d.logs.night_snack = { status: 'skipped', items: null, updatedAt: 'x' }
    assert.equal(summarizeDay(d).completionPercent, 100)
    d.logs.night_snack = done()
    const s = summarizeDay(d)
    assert.equal(s.completionPercent, 100)
    assert.equal(s.optionalDone, 1)
  })

  it('skipped and pending meals add nothing', () => {
    const d = day()
    d.logs.night_snack = { status: 'skipped', items: null, updatedAt: 'x' }
    assert.equal(summarizeDay(d).consumed.kcal, 0)
  })
})

describe('grocery list', () => {
  const groceryCtx = (overrides: Partial<GroceryContext> = {}): GroceryContext => ({
    slots: createDefaultSlots(),
    templates: createDefaultMealTemplates(),
    weeklyPlan: createDefaultWeeklyPlan(),
    foods,
    eggsEnabled: false,
    excludedFoodIds: [],
    includeOptional: true,
    isWorkoutDay: (d) => [1, 2, 4, 6].includes(d),
    ...overrides,
  })

  it('leaves out PG food in PG meals and water, but keeps roti used at breakfast', () => {
    const totals = weeklyGroceryQuantities(groceryCtx())
    assert.ok(!totals.has('rice') && !totals.has('pg-dal') && !totals.has('pg-sabzi') && !totals.has('water'))
    // Paneer bhurji with 2 roti on Wednesday and Sunday.
    assert.equal(totals.get('roti'), 4)
    assert.ok(!totals.has('egg'), 'no eggs unless enabled and planned')
  })

  it('sums the week from the plan (bananas: 4 gym days + 3 morning snacks + oats + snacks)', () => {
    const totals = weeklyGroceryQuantities(groceryCtx())
    // pre-workout ×4, morning snack ×3, oats breakfast ×2 (Tue, Sat), banana & peanuts ×1 (Tue), milk + banana ×1 (Sun)
    assert.equal(totals.get('banana'), 4 + 3 + 2 + 1 + 1)
  })

  it('optional snacks can be left out', () => {
    const withOptional = weeklyGroceryQuantities(groceryCtx())
    const without = weeklyGroceryQuantities(groceryCtx({ includeOptional: false }))
    assert.ok((withOptional.get('almonds') ?? 0) > 0)
    assert.equal(without.get('almonds'), undefined)
    assert.equal(without.get('dates'), undefined)
  })

  it('rounds up, applies manual quantities and keeps the purchased ticks', () => {
    const list = buildGroceryList(groceryCtx(), { purchased: ['milk'], adjustments: { paneer: 1000 } })
    const milk = list.find((i) => i.foodId === 'milk')!
    const paneer = list.find((i) => i.foodId === 'paneer')!
    assert.equal(milk.purchased, true)
    assert.equal(milk.quantity % 500, 0)
    assert.equal(paneer.quantity, 1000)
    assert.equal(paneer.adjusted, true)
    assert.equal(paneer.display, '1 kg')
  })
})
