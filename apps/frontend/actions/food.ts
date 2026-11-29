"use server";

import { fetchApi, readApiData } from "@/lib/server/api";
import { toErrorMessage } from "@/lib/utils";

export type FoodMacros = {
  name?: string;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  needsManualScan?: boolean;
  // Warn about inconsistent labels without changing their values.
  energyMismatch?: boolean;
  // Required for scan-sourced saves; incomplete lookups use typed-meal validation.
  scanToken?: string;
};

export type ScanResult = {
  imageStatus: "valid" | "not_nutrition_label" | "unclear";
  macros: { calories: number; protein: number; carbs: number; fat: number; servingSize?: number | null };
  additionalNutrients?: Record<string, number>;
  macrosInconsistent: boolean;
  scanToken?: string;
};

// Exceed the backend's 60s budget so its timeout message reaches the user first.
const SCAN_CLIENT_TIMEOUT_MS = 70000;

export async function lookupBarcode(
  barcode: string
): Promise<{ data?: FoodMacros; message?: string }> {
  const cleaned = barcode.trim();
  if (!/^\d{8,14}$/.test(cleaned)) {
    return { message: "Enter a valid barcode (8-14 digits)" };
  }

  try {
    const response = await fetchApi(`/barcode/${cleaned}`);
    const data = await readApiData<FoodMacros>(response);
    return { data };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to look up this barcode") };
  }
}

export async function scanFoodImage(
  image: Blob
): Promise<{ data?: ScanResult; message?: string }> {
  if (!image || image.size === 0) {
    return { message: "No image provided" };
  }

  const formData = new FormData();
  formData.append("image", image, "nutrition-label.jpg");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SCAN_CLIENT_TIMEOUT_MS);

  try {
    const response = await fetchApi("/barcode/scan-image", {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });
    const data = await readApiData<ScanResult>(response);
    return { data };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { message: "The scan took too long. Please try again." };
    }
    return { message: toErrorMessage(error, "Unable to scan this image") };
  } finally {
    clearTimeout(timeout);
  }
}
