import * as recipes from "../services/recipeService.js"
import { sendSuccess } from "../utils/response.js"

const handler = (action, status = 200) => async (req, res, next) => {
  try {
    const result = await action(req)
    if (status === 204) return res.sendStatus(204)
    sendSuccess(res, result, "Success", status)
  } catch (error) { next(error) }
}
export const listRecipesHandler = handler((req) => recipes.listRecipes(req.user.userId))
export const getRecipeHandler = handler((req) => recipes.getRecipe(req.params.id, req.user.userId))
export const createRecipeHandler = handler((req) => recipes.createRecipe(req.user.userId, req.body), 201)
export const editRecipeHandler = handler((req) => recipes.editRecipe(req.params.id, req.user.userId, req.body))
export const removeRecipeHandler = handler((req) => recipes.removeRecipe(req.params.id, req.user.userId), 204)
export const logRecipeHandler = handler((req) => recipes.logRecipe(req.params.id, req.user.userId, req.body), 201)
export const logBuilderHandler = handler((req) => recipes.logBuilder(req.user.userId, req.body), 201)
