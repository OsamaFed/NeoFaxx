import { AppError } from "../utils/errors.js"
import { createScanSessionId } from "../utils/scanSession.js"
import { sendSuccess } from "../utils/response.js"
import { getFoodByBarcode, scanFoodImageService } from "../services/foodService.js"

export async function getFoodByBarcodeHandler(req, res, next) {
  try {
    const food = await getFoodByBarcode(req.user.userId, req.params.barcode)
    sendSuccess(res, food, "Food item retrieved")
  } catch (error) {
    next(error)
  }
}

export async function scanFoodImageHandler(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError("An image file is required", 400)
    }
    const sessionId = createScanSessionId(req.user)
    const nutritionData = await scanFoodImageService(req.user.userId, req.file.buffer, { sessionId })
    sendSuccess(res, nutritionData, "Food scanned successfully")
  } catch (error) {
    next(error)
  }
}
