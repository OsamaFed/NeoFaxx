import assert from "node:assert/strict"
import test, { mock } from "node:test"
import { db } from "../src/config/db.js"
import { createRecipeSchema, updateRecipeSchema, logRecipeSchema, logBuilderSchema } from "../src/schemas/recipeSchemas.js"
import { updateMealSchema } from "../src/schemas/foodSchemas.js"
import { scaleRecipeIngredients, scaleRecipeTotals, recipeTotals, recipeStatus } from "../src/utils/recipeNutrition.js"
import { createRecipe, editRecipe, getRecipe, listRecipes, removeRecipe, logRecipe, logBuilder } from "../src/services/recipeService.js"
import { editMeal } from "../src/services/mealsService.js"
import { clearCache, getCached, setCached } from "../src/utils/cache.js"

const ingredient = { name: "Rice", quantity: 100, unit: "g", calories: 400, protein: 0, carbs: 100, fat: 0 }
const body = { name: "Rice bowl", servings: 2, ingredients: [ingredient] }
const code = (expected) => (error) => error.code === expected

test("recipe schemas enforce finite bounds, names, units, yield and real dates; strip scan/snapshots", () => {
  const parsed = createRecipeSchema.parse({ ...body, source: "scan", scanToken: "x", calories: 999 })
  assert.deepEqual(parsed, body)
  assert.deepEqual(updateMealSchema.parse({ ingredients: [ingredient] }), {})
  for (const patch of [{ name: "  " }, { servings: 0 }, { servings: 1.5 }, { servings: 101 }, { ingredients: [] }, { ingredients: Array(51).fill(ingredient) }]) {
    assert.equal(createRecipeSchema.safeParse({ ...body, ...patch }).success, false)
  }
  for (const patch of [{ quantity: 0 }, { quantity: 5001 }, { quantity: Infinity }, { calories: NaN }, { calories: 20001 }, { protein: 5001 }, { fat: -1 }, { unit: "kg" }, { basis: { ...ingredient, quantity: 0 } }]) {
    assert.equal(createRecipeSchema.safeParse({ ...body, ingredients: [{ ...ingredient, ...patch }] }).success, false)
  }
  assert.equal(updateRecipeSchema.safeParse({ source: "scan" }).success, false)
  for (const servingsLogged of [0, 0.009, 101, Infinity]) assert.equal(logRecipeSchema.safeParse({ servingsLogged }).success, false)
  for (const date of ["2026-02-29", "2026-04-31", "2026-1-01"]) assert.equal(logRecipeSchema.safeParse({ date, servingsLogged: 0.5 }).success, false)
  assert.equal(logRecipeSchema.safeParse({ date: "2024-02-29", servingsLogged: 0.01 }).success, true)
  assert.equal(logBuilderSchema.safeParse({ ...body, servingsLogged: 0.5 }).success, true)
})

test("barcode 250g recomputes from fractional stable per100g basis and does not drift", () => {
  const basis = { quantity: 100, calories: 123.4, protein: 2.34, carbs: 25, fat: 1 }
  const [current] = scaleRecipeIngredients([{ ...ingredient, quantity: 250, calories: 999, basis }])
  assert.equal(current.calories, 309)
  assert.equal(current.protein, 5.85)
  assert.deepEqual(current.basis, basis)
  const [half] = scaleRecipeIngredients([current], 0.5)
  assert.equal(half.calories, 154)
  const [restored] = scaleRecipeIngredients([half], 2)
  assert.deepEqual(restored, current)
  assert.notEqual(restored.basis, basis)
  assert.equal(recipeTotals([current]).calories, 309)
})

test("classification preserves normal/warning and rejects blocked, with scaled ingredient and total caps", () => {
  assert.equal(recipeStatus(ingredient), "normal")
  assert.equal(recipeStatus({ ...ingredient, calories: 470 }), "warning")
  assert.throws(() => recipeStatus({ ...ingredient, calories: 600 }), code("RECIPE_BLOCKED"))
  assert.throws(() => scaleRecipeIngredients([ingredient], 51), code("RECIPE_BOUNDS"))
  assert.throws(() => scaleRecipeIngredients([{ ...ingredient, quantity: 1, basis: { ...ingredient, quantity: 0.01 } }]), code("RECIPE_BOUNDS"))
  assert.throws(() => recipeTotals(Array(51).fill(ingredient)), code("RECIPE_BOUNDS"))
  assert.deepEqual(scaleRecipeTotals({ calories: "2", protein: "0.02", carbs: "0.02", fat: "0" }, 1 / 3),
    { calories: 1, protein: 0.01, carbs: 0.01, fat: 0 })
  // Reject overflow before rounding could hide it at the supported ceiling.
  assert.throws(() => scaleRecipeTotals({ ...ingredient, calories: 20000, carbs: 0 }, 1.00001), code("RECIPE_BOUNDS"))
  assert.throws(() => scaleRecipeTotals({ calories: 0, protein: 5000, carbs: 0, fat: 0 }, 1.0000001), code("RECIPE_BOUNDS"))
})

test("CRUD ownership, transaction cap, JSON serialization and cache isolation", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache() })
  let stored
  let count = 0
  const calls = []
  const tx = { one: async (sql, values) => {
    calls.push(sql)
    if (sql.includes("FOR UPDATE")) return { id: values[0] }
    if (sql.includes("count(*)")) return { count }
    assert.equal(typeof values[3], "string")
    stored = { id: 10, user_id: values[0], ...body, ingredients: JSON.parse(values[3]), ...recipeTotals(JSON.parse(values[3])) }
    return structuredClone(stored)
  } }
  mock.method(db, "tx", async (callback) => callback(tx))
  mock.method(db, "oneOrNone", async (sql, values) => {
    const userId = sql.startsWith("UPDATE") ? values[0] : values[1]
    if (userId !== 7 || !stored) return null
    if (sql.startsWith("UPDATE")) stored = { ...stored, name: values[1], ingredients: JSON.parse(values[3]) }
    return structuredClone(stored)
  })
  mock.method(db, "result", async (_sql, values) => ({ rowCount: values[1] === 7 ? 1 : 0 }))
  mock.method(db, "any", async (sql, values) => {
    assert.ok(sql.includes("ORDER BY created_at DESC, id DESC"))
    assert.deepEqual(values, [7])
    return [stored]
  })
  setCached(7, "sentinel", true)
  await createRecipe(7, body)
  assert.ok(calls[0].includes("FOR UPDATE"))
  assert.ok(calls[1].includes("count(*)"))
  assert.equal((await getRecipe(10, 7)).name, body.name)
  assert.equal((await listRecipes(7)).length, 1)
  assert.equal((await editRecipe(10, 7, { name: "New name" })).name, "New name")
  await removeRecipe(10, 7)
  for (const action of [() => getRecipe(10, 8), () => editRecipe(10, 8, { name: "bad" }), () => removeRecipe(10, 8), () => logRecipe(10, 8, { servingsLogged: 1 })]) {
    await assert.rejects(action, code("RECIPE_NOT_FOUND"))
  }
  count = 100
  await assert.rejects(() => createRecipe(7, body), code("RECIPE_LIMIT"))
  assert.equal(getCached(7, "sentinel"), true)
})

test("one-off and saved logs use final quantities/status, immutable snapshots and invalidate only logging user", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache() })
  const recipe = { ...body, ...recipeTotals(body.ingredients), ingredients: scaleRecipeIngredients(body.ingredients) }
  let inserts = 0
  mock.method(db, "oneOrNone", async (_sql, values) => values[1] === 7 ? recipe : null)
  mock.method(db, "one", async (sql, values) => {
    assert.ok(sql.startsWith("INSERT INTO meals"))
    inserts++
    return { name: values[1], calories: values[2], validation_status: values[8], serving_size: values[9], serving_unit: values[10], ingredients: JSON.parse(values[11]) }
  })
  setCached(7, "sentinel", true)
  setCached(8, "sentinel", true)
  const meal = await logRecipe(10, 7, { servingsLogged: 0.5, date: "2026-12-31" })
  assert.equal(meal.calories, 100)
  assert.equal(meal.ingredients[0].quantity, 25)
  assert.equal(meal.ingredients[0].basis.quantity, 100)
  assert.equal(meal.name, body.name)
  assert.equal(meal.serving_size, 0.5)
  assert.equal(meal.serving_unit, "serving")
  assert.equal(getCached(7, "sentinel"), undefined)
  assert.equal(getCached(8, "sentinel"), true)
  recipe.ingredients[0].quantity = 999
  assert.equal(meal.ingredients[0].quantity, 25)
  const warningBody = { ...body, servings: 1, ingredients: [{ ...ingredient, calories: 470 }] }
  assert.equal((await logBuilder(7, { ...warningBody, servingsLogged: 1 })).validation_status, "warning")
  assert.equal((await logBuilder(7, { ...warningBody, servingsLogged: 0.01 })).validation_status, "normal")
  // Recipe normal under the absolute floor, but final logged quantities blocked.
  await assert.rejects(() => logBuilder(7, { ...body, servings: 1, ingredients: [{ ...ingredient, quantity: 1, calories: 10, carbs: 0.5 }], servingsLogged: 100 }), code("RECIPE_BLOCKED"))
  await assert.rejects(() => logBuilder(7, { ...body, servings: 1, servingsLogged: 100 }), code("RECIPE_BOUNDS"))
  assert.equal(inserts, 3)
})

test("recipe meal edits resize stable snapshots, reject blocked resize, preserve rename and detach composition", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache() })
  let stored = { id: 1, ...ingredient, serving_size: 1, serving_unit: "serving", ingredients: scaleRecipeIngredients([ingredient]) }
  mock.method(db, "oneOrNone", async (sql, values) => {
    if (sql.startsWith("UPDATE")) {
      for (const match of sql.matchAll(/(\w+) = \$(\d+)/g)) {
        if (["id", "user_id"].includes(match[1])) continue
        const value = values[Number(match[2]) - 1]
        stored[match[1]] = match[1] === "ingredients" && value !== null ? JSON.parse(value) : value
      }
    }
    return structuredClone(stored)
  })
  const original = structuredClone(stored.ingredients)
  await editMeal(1, 7, { name: "Renamed" })
  assert.deepEqual(stored.ingredients, original)
  await editMeal(1, 7, { serving_size: 0.5, serving_unit: "serving" })
  assert.equal(stored.calories, 200)
  assert.equal(stored.ingredients[0].quantity, 50)
  assert.deepEqual(stored.ingredients[0].basis, original[0].basis)
  await editMeal(1, 7, { calories: 400, protein: 0, carbs: 100, fat: 0, serving_size: 1, serving_unit: "serving" })
  assert.equal(stored.ingredients[0].quantity, 100)
  await editMeal(1, 7, { calories: 404 })
  assert.equal(stored.ingredients, null)
  stored = { ...stored, calories: 10, carbs: 0.5, serving_size: 1, ingredients: scaleRecipeIngredients([{ ...ingredient, quantity: 1, calories: 10, carbs: 0.5 }]) }
  await assert.rejects(() => editMeal(1, 7, { serving_size: 100, serving_unit: "serving" }), code("RECIPE_BLOCKED"))
})

test("logging scales whole recipe totals rather than rounded snapshots, including decimal grams and half servings", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache() })
  const ingredients = scaleRecipeIngredients([
    { ...ingredient, name: "A", quantity: 0.7, calories: 1, protein: 0.01, carbs: 0.01 },
    { ...ingredient, name: "B", quantity: 1.1, calories: 1, protein: 0.01, carbs: 0.01 }
  ])
  const recipe = { name: "Rounding boundary", servings: 3, ingredients, calories: 2, protein: "0.02", carbs: "0.02", fat: "0.00" }
  mock.method(db, "oneOrNone", async () => structuredClone(recipe))
  mock.method(db, "one", async (_sql, values) => ({ calories: values[2], protein: values[3], carbs: values[4], fat: values[5], validation_status: values[8], ingredients: JSON.parse(values[11]) }))
  for (const servingsLogged of [1, 0.5]) {
    const meal = await logRecipe(1, 7, { servingsLogged })
    const ratio = servingsLogged / 3
    assert.equal(meal.calories, Math.round(2 * ratio))
    assert.equal(meal.protein, Math.round(0.02 * ratio * 100) / 100)
    assert.equal(meal.carbs, Math.round(0.02 * ratio * 100) / 100)
    assert.equal(meal.fat, 0)
    assert.equal(meal.validation_status, "normal")
    assert.deepEqual(meal.ingredients.map((item) => item.quantity), [0.7 * ratio, 1.1 * ratio])
    assert.deepEqual(meal.ingredients.map((item) => item.basis), ingredients.map((item) => item.basis))
    const unsaved = await logBuilder(7, { name: recipe.name, servings: 3, ingredients, servingsLogged })
    assert.deepEqual(unsaved, meal)
  }
})

test("snapshot resize scales existing whole meal totals independently of ingredient rounding", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache() })
  const existing = { calories: 2, protein: "0.02", carbs: "0.02", fat: "0.00", serving_size: 3, serving_unit: "serving",
    ingredients: scaleRecipeIngredients([
      { ...ingredient, quantity: 0.7, calories: 1, protein: 0.01, carbs: 0.01 },
      { ...ingredient, quantity: 1.1, calories: 1, protein: 0.01, carbs: 0.01 }
    ]) }
  const updates = []
  mock.method(db, "oneOrNone", async (sql, values) => {
    if (sql.startsWith("UPDATE")) updates.push(Object.fromEntries([...sql.matchAll(/(\w+) = \$(\d+)/g)]
      .filter((match) => !["id", "user_id"].includes(match[1])).map((match) => [match[1], values[Number(match[2]) - 1]])))
    return structuredClone(existing)
  })
  for (const size of [1, 0.5]) {
    const nutrition = size === 1 ? { calories: 1, protein: 0.01, carbs: 0.01, fat: 0 } : {}
    await editMeal(1, 7, { ...nutrition, serving_size: size, serving_unit: "serving" })
    const fields = updates.at(-1)
    assert.equal(fields.calories, Math.round(2 * size / 3))
    assert.equal(fields.protein, Math.round(0.02 * size / 3 * 100) / 100)
    assert.equal(fields.validation_status, "normal")
    assert.deepEqual(JSON.parse(fields.ingredients).map((item) => item.quantity), [0.7 * (size / 3), 1.1 * (size / 3)])
  }
})

test("scaling a max-quantity ingredient by a serving ratio is allowed when nutrition stays in bounds", () => {
  const big = {
    name: "Rice", quantity: 5000, unit: "g",
    calories: 100, protein: 2, carbs: 20, fat: 0,
    basis: { quantity: 100, calories: 100, protein: 2, carbs: 20, fat: 0 }
  }
  // 5000 g logged at 2x: the stored ingredient is the whole recipe, and the
  // nutrition is still well inside the absolute ceilings.
  const [scaled] = scaleRecipeIngredients([big], 2)
  assert.equal(scaled.quantity, 10000)
  // An absurd ratio still fails on the nutrition bounds.
  assert.throws(() => scaleRecipeIngredients([big], 100), code("RECIPE_BOUNDS"))
})
