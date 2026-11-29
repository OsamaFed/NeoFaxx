import { Router } from "express"
import multer from "multer"
import { authenticateToken } from "../middleware/auth.js"
import { validateParams } from "../middleware/validate.js"
import { barcodeParamSchema } from "../schemas/foodSchemas.js"
import { scanRateLimiter } from "../middleware/rateLimiters.js"
import { AppError } from "../utils/errors.js"
import { getFoodByBarcodeHandler, scanFoodImageHandler } from "../controllers/foodController.js"

const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      return cb(new AppError("Only image files (JPEG, PNG, WebP, GIF) are allowed", 400))
    }
    cb(null, true)
  },
})

function uploadImage(req, res, next) {
  upload.single("image")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(new AppError("Images must be 10MB or smaller", 413))
      }
      return next(new AppError("Image upload failed", 400))
    }
    if (err) return next(err)
    next()
  })
}

const router = Router()

router.use(authenticateToken)
router.get("/:barcode", validateParams(barcodeParamSchema), getFoodByBarcodeHandler)
router.post("/scan-image", scanRateLimiter, uploadImage, scanFoodImageHandler)

export default router
