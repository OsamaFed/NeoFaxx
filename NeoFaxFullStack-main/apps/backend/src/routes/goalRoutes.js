import { Router } from "express"
import { authenticateToken } from "../middleware/auth.js"
import { calculationRateLimiter } from "../middleware/rateLimiters.js"
import { validateBody } from "../middleware/validate.js"
import { createGoalsSchema, updateGoalsSchema } from "../schemas/foodSchemas.js"
import { calculateCaloriesSchema } from "../schemas/calorieSchemas.js"
import { getGoalsHandler, createGoalsHandler, updateGoalsHandler } from "../controllers/goalsController.js"
import { calculateCaloriesHandler } from "../controllers/calorieController.js"

const router = Router()

// Public for pre-account onboarding: keep above auth and throttled; other routes stay below auth.
router.post(
  "/calculate-calories",
  calculationRateLimiter,
  validateBody(calculateCaloriesSchema),
  calculateCaloriesHandler
 )

router.use(authenticateToken)
router.get("/", getGoalsHandler)
router.post("/", validateBody(createGoalsSchema), createGoalsHandler)
router.patch("/", validateBody(updateGoalsSchema), updateGoalsHandler)

export default router
