import { Router } from "express"
import { authenticateToken } from "../middleware/auth.js"
import { validateBody, validateParams, validateQuery } from "../middleware/validate.js"
import {
  createMealSchema,
  updateMealSchema,
  idParamSchema,
  dateParamSchema,
  dateRangeParamSchema,
  mealHistoryQuerySchema
} from "../schemas/foodSchemas.js"
import {
  createMealHandler,
  deleteMealHandler,
  updateMealHandler,
  getDayDataHandler,
  getMealsRangeHandler,
  getMealHistoryHandler,
  getOverviewHandler
} from "../controllers/mealsController.js"

const router = Router()

router.use(authenticateToken)
router.get("/stats/overview{/:date}", validateParams(dateParamSchema), getOverviewHandler)
router.get("/day/:date", validateParams(dateParamSchema), getDayDataHandler)
router.get("/range/:start/:end", validateParams(dateRangeParamSchema), getMealsRangeHandler)
router.get("/history", validateQuery(mealHistoryQuerySchema), getMealHistoryHandler)
router.post("/", validateBody(createMealSchema), createMealHandler)
router.delete("/:id", validateParams(idParamSchema), deleteMealHandler)
router.patch("/:id", validateParams(idParamSchema), validateBody(updateMealSchema), updateMealHandler)

export default router
