import { z } from "zod"

export const calculateCaloriesSchema = z.object({
  weightKg: z.number().positive("Weight must be a positive number (kg)"),
  heightCm: z.number().positive("Height must be a positive number (cm)"),
  age: z.number().int().positive("Age must be a positive integer (years)"),
  gender: z.enum(["male", "female"], "Gender must be male or female"),
  activityLevel: z.enum(
    ["sedentary", "light", "moderate", "active"],
    "Activity level must be one of: sedentary, light, moderate, active"
  )
})