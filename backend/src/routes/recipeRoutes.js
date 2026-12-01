import { Router } from "express"
import { authenticateToken } from "../middleware/auth.js"
import { validateBody, validateParams } from "../middleware/validate.js"
import { idParamSchema } from "../schemas/foodSchemas.js"
import { createRecipeSchema, updateRecipeSchema, logRecipeSchema, logBuilderSchema } from "../schemas/recipeSchemas.js"
import { listRecipesHandler, getRecipeHandler, createRecipeHandler, editRecipeHandler, removeRecipeHandler, logRecipeHandler, logBuilderHandler } from "../controllers/recipeController.js"

const router = Router()
router.use(authenticateToken)
router.get("/", listRecipesHandler)
router.post("/", validateBody(createRecipeSchema), createRecipeHandler)
router.post("/log", validateBody(logBuilderSchema), logBuilderHandler)
router.get("/:id", validateParams(idParamSchema), getRecipeHandler)
router.patch("/:id", validateParams(idParamSchema), validateBody(updateRecipeSchema), editRecipeHandler)
router.delete("/:id", validateParams(idParamSchema), removeRecipeHandler)
router.post("/:id/log", validateParams(idParamSchema), validateBody(logRecipeSchema), logRecipeHandler)
export default router
