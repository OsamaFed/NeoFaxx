import jwt from "jsonwebtoken"
import { randomUUID } from "crypto"
import { AppError } from "../utils/errors.js"
import { findFoodByBarcode } from '../repositories/foodRepository.js'
import { inferMissingMacro, macrosAreAllZero, validateMacros } from '../utils/validation.js'
import { sniffImageType } from '../utils/fileValidation.js'
import { parseNutritionImage } from './scanProvider.js'

function roundValue(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  return Number(value.toFixed(1))
}

function macrosMatchCalories(macros) {
  try {
    validateMacros(macros.calories, macros.protein, macros.carbs, macros.fat)
    return true
  } catch {
    return false
  }
}

const SCAN_TOKEN_TTL = "10m"

function snapshotValues(macros) {
  const values = {
    calories: macros.calories,
    protein: macros.protein,
    carbs: macros.carbs,
    fat: macros.fat
  }
  if (!Object.values(values).every((v) => typeof v === "number" && Number.isFinite(v))) {
    return null
  }
  return values
}

// Bind complete scan values to this user for verifyScanToken; incomplete lookups get no exemption.
function issueScanToken(userId, macros) {
  const snapshot = snapshotValues(macros)
  if (snapshot === null) return null
  return jwt.sign({ userId, jti: randomUUID(), type: "scan", snapshot }, process.env.JWT_SECRET, {
    expiresIn: SCAN_TOKEN_TTL
  })
}

export async function scanFoodImageService(userId, imageBuffer, options = {}) {
  if (!imageBuffer || imageBuffer.length === 0) {
    throw new AppError("An image file is required", 400)
  }

  const mimeType = sniffImageType(imageBuffer)
  if (!mimeType) {
    throw new AppError("Invalid file type: only image files are allowed", 400)
  }

  const parsed = await parseNutritionImage(imageBuffer, mimeType, options)
  const macrosInconsistent = macrosAreAllZero(parsed.macros) || !macrosMatchCalories(parsed.macros)

  return {
    imageStatus: parsed.imageStatus,
    macros: parsed.macros,
    additionalNutrients: parsed.additionalNutrients,
    macrosInconsistent,
    scanToken: issueScanToken(userId, parsed.macros)
  }
}

export async function getFoodByBarcode(userId, barcode) {
  const data = await findFoodByBarcode(barcode)
  const { product } = data
  const { data_quality_errors_tags = [] } = product

  const hasEnergyMismatch = data_quality_errors_tags.some(
    tag => tag.includes("energy-value-in-kcal-does-not-match")
  )

  const name = product.product_name || "Unknown"
  const calories = roundValue(product.nutriments?.["energy-kcal_100g"])
  const protein = roundValue(product.nutriments?.proteins_100g)
  const carbs = roundValue(product.nutriments?.carbohydrates_100g)
  const fat = roundValue(product.nutriments?.fat_100g)

  const scanToken = issueScanToken(userId, { calories, protein, carbs, fat })

  if (hasEnergyMismatch) {
    if (protein === null || carbs === null || fat === null) {
      return { name, calories: null, protein, carbs, fat, needsManualScan: true }
    }
    // Preserve label values despite disagreement; the frontend warns rather than silently correcting.
    return { ...inferMissingMacro(name, calories, protein, carbs, fat), energyMismatch: true, scanToken }
  }

  return { ...inferMissingMacro(name, calories, protein, carbs, fat), scanToken }
}
