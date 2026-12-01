import { t, type Locale, type TranslationKey } from "./dictionary/index.ts";

// Preserve English server text; unknown Arabic messages use a translated fallback.
const ERROR_KEYS: Record<string, TranslationKey> = {
  "Email and password are required": "emailPasswordRequired",
  "Invalid email or password": "errInvalidCredentials",
  "Email address is already registered": "errEmailRegistered",
  "Incorrect current password": "errIncorrectPassword",
  "Current password is required": "errCurrentPasswordRequired",
  "Both current and new passwords are required": "errBothPasswordsRequired",
  "This account uses Google sign-in and has no password to change": "errGoogleNoPassword",
  "Cannot change email for accounts linked to Google sign-in": "errGoogleEmailLocked",
  "Email confirmation does not match this account": "errEmailConfirmationMismatch",
  "New name is required": "errNewNameRequired",
  "New email is required": "errNewEmailRequired",
  "Invalid or expired code": "errInvalidCode",
  "Google ID token is required": "errGoogleIdTokenRequired",
  "Invalid or expired Google token": "errInvalidGoogleToken",
  "Google email not verified": "errGoogleEmailUnverified",
  "Account conflict, please try again": "errAccountConflict",
  "Unable to create an account with these details": "errAccountCreationFailed",
  "Missing required fields": "errMissingFields",
  "Provide either the current password or the account email": "errPasswordOrEmailRequired",
  "User not found": "errUserNotFound",
  "User profile not found": "errUserProfileNotFound",
  "User no longer exists": "errUserGone",
  "Session ended. Please sign in again.": "errSessionEnded",
  "Token has been revoked": "errTokenRevoked",
  "Refresh token is required": "errRefreshTokenRequired",
  "Invalid or expired refresh token": "errInvalidRefreshToken",
  "Authorization token required": "errAuthRequired",
  "Invalid or expired token": "errInvalidToken",
  "Too many requests. Please wait a minute.": "errRateLimited",
  "Too many sign-in attempts. Please try again in 15 minutes.": "errRateLimitedSignIn15",
  "Too many accounts created from this address. Please try again later.": "errRateLimitedRegister",
  "Too many sign-in attempts. Please try again shortly.": "errRateLimitedSignInShort",
  "Too many attempts. Please try again shortly.": "errRateLimitedAttemptsShort",
  "Too many scans. Please wait a moment before trying again.": "errRateLimitedScans",
  "Too many calculations. Please try again shortly.": "errRateLimitedCalculations",
  "Too many reset requests. Please try again in 15 minutes.": "errRateLimitedResetRequests",
  "Too many attempts. Please try again in 15 minutes.": "errRateLimitedAttempts15",
  "Validation failed": "errValidationFailed",
  "Internal Server Error": "errInternalServer",
  "API request failed": "errApiRequestFailed",
  "Route not found": "errRouteNotFound",
  "Unable to update name": "errUpdateNameFailed",
  "Unable to update email": "errUpdateEmailFailed",
  "Unable to update password": "errUpdatePasswordFailed",
  "Unable to delete account": "errDeleteAccountFailed",
  "Unable to send the code": "errSendCodeFailed",
  "Unable to reset your password": "errResetPasswordFailed",

  'Gender must be "male" or "female"': "errGenderInvalid",
  "Weight must be a positive number (kg)": "errWeightInvalid",
  "Height must be a positive number (cm)": "errHeightInvalid",
  "Age must be a positive integer (years)": "errAgeInvalid",

  "Serving size and unit must be provided together": "errServingPair",
  "Meal name is required": "errMealNameRequired",
  "A valid calorie amount is required": "errCaloriesInvalid",
  "A positive calorie goal is required": "errCalorieGoalPositive",
  "Missing required fields: name or calories": "errMealFieldsRequired",
  "Missing required field: calories": "errCaloriesRequired",
  "Meal not found": "errMealNotFound",
  "User goals not found": "errGoalsNotFound",
  "Goals already exist for this account, use update instead": "errGoalsAlreadyExist",
  "Macro values must be numeric": "errMacrosNumeric",
  "Macro values must be finite numbers": "errMacrosFinite",
  "Calorie count does not match macro values": "errCaloriesMismatch",
  "Calorie and macro values are too far apart to save": "errValuesTooFar",
  "Calorie and macro values differ; confirmation required": "errConfirmationRequired",
  "Meal values differ too much from the scanned values": "errScanValuesMismatch",
  "Invalid or expired scan token": "errScanTokenInvalid",
  "Invalid scan token": "errScanTokenInvalid",
  "Invalid meal date": "errMealDateInvalid",
  "Start date must be on or before end date": "errDateRangeInvalid",

  "Unable to complete recipe request": "recipeActionError",
  "Recipe not found": "errRecipeNotFound",
  "Recipe limit reached": "errRecipeLimit",
  "Recipe nutrition exceeds supported bounds": "errRecipeBounds",
  "Recipe calories and macros are too far apart": "errRecipeTooFar",
  "Food not found": "errFoodNotFound",
  "The food database is temporarily unavailable, please try again shortly": "errFoodDbUnavailable",

  "An image file is required": "errImageRequired",
  "Invalid file type: only image files are allowed": "errFileTypeInvalid",
  "Only image files (JPEG, PNG, WebP, GIF) are allowed": "errImageTypesOnly",
  "Images must be 10MB or smaller": "errImageTooLarge",
  "Image upload failed": "errImageUploadFailed",
  "The nutrition scanning service is not configured, please contact support": "errScanNotConfigured",
  "The scanning service took too long, please try again": "errScanTimeout",
  "The scan took too long. Please try again.": "errScanTookTooLong",
  "The scanning service is busy right now, please try again shortly": "errScanBusy",
  "The scanning service denied access, please check your API key and account": "errScanDenied",
  "The nutrition scanning service is temporarily unavailable, please try again shortly": "errScanUnavailable",
  "Your TokenHarbor account email is not verified yet, please verify it at tokenharbor.ai/dashboard and try again": "errScanEmailUnverified",
  "This image does not appear to be a nutrition facts label": "errNotNutritionLabel",
  "The nutrition label is too unclear to read, please retake the photo": "errLabelUnclear",
  "The nutrition label could not be read. Please try a clearer photo": "errLabelUnreadable",
  "Enter a valid barcode (8-14 digits)": "errBarcodeInvalid",
  "No image provided": "errNoImage",

  "Unable to add meal": "errAddMealFailed",
  "Unable to update meal": "unableToUpdateMeal",
  "Unable to delete meal": "unableToDeleteMeal",
  "Unable to save goals": "errSaveGoalsFailed",
  "Unable to look up this barcode": "unableToLoadBarcode",
  "Unable to scan this image": "unableToScanImage",
  "Something went wrong": "somethingWentWrong",
};

type ErrorCopy = { key: TranslationKey; vars?: Record<string, string | number> };

const PATTERNS: Array<[RegExp, (match: RegExpMatchArray) => ErrorCopy]> = [
  [/^Date range cannot exceed (\d+) days$/, (match) => ({
    key: "errDateRangeTooLong",
    vars: { n: Number(match[1]) },
  })],
  [/^Activity level must be one of: .+$/, () => ({ key: "errActivityInvalid" })],
];

export function serverErrorCopy(message: string): ErrorCopy | null {
  // Reject inherited keys such as "toString" rather than returning functions to React.
  const key = Object.hasOwn(ERROR_KEYS, message) ? ERROR_KEYS[message] : undefined;
  if (key) return { key };
  for (const [pattern, copy] of PATTERNS) {
    const match = message.match(pattern);
    if (match) return copy(match);
  }
  return null;
}

export function translateServerError(
  locale: Locale | undefined,
  message: string | null | undefined,
  fallbackKey: TranslationKey = "somethingWentWrong"
): string {
  if (!message) return t(locale === "ar" ? "ar" : "en", fallbackKey);
  if (locale !== "ar") return message;
  const copy = serverErrorCopy(message);
  return copy ? t("ar", copy.key, copy.vars) : t("ar", "errUnknown");
}
