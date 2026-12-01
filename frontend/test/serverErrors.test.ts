import assert from "node:assert/strict";
import test from "node:test";

import { translateServerError } from "../lib/i18n/serverErrors.ts";
import { dictionary } from "../lib/i18n/dictionary/index.ts";

// Server actions answer in English; the Arabic UI must never print that raw
// text. English stays byte-for-byte identical so existing screens don't change.

test("English errors keep the server's exact wording", () => {
  const message = "Invalid email or password";
  assert.equal(translateServerError("en", message), message);
  assert.equal(translateServerError(undefined, message), message);
});

test("Arabic translates auth and account errors from the backend", () => {
  assert.equal(
    translateServerError("ar", "Invalid email or password"),
    dictionary.ar.errInvalidCredentials,
  );
  assert.equal(
    translateServerError("ar", "Email address is already registered"),
    dictionary.ar.errEmailRegistered,
  );
  assert.equal(
    translateServerError("ar", "Session ended. Please sign in again."),
    dictionary.ar.errSessionEnded,
  );
});

test("Arabic translates action fallbacks and reader-facing validation errors", () => {
  assert.equal(
    translateServerError("ar", "Unable to add meal"),
    dictionary.ar.errAddMealFailed,
  );
  assert.equal(
    translateServerError("ar", "Meal name is required"),
    dictionary.ar.errMealNameRequired,
  );
  assert.equal(
    translateServerError("ar", "This image does not appear to be a nutrition facts label"),
    dictionary.ar.errNotNutritionLabel,
  );
});

test("dynamic server messages keep their numbers in Arabic", () => {
  const translated = translateServerError("ar", "Date range cannot exceed 31 days");
  assert.equal(translated, "لا يمكن أن تتجاوز الفترة ٣١ يومًا.");
  assert.equal(
    translateServerError("ar", "Activity level must be one of: sedentary, light, moderate, active"),
    dictionary.ar.errActivityInvalid,
  );
});

test("rate limiter messages keep their distinct wait times in Arabic", () => {
  const cases = [
    ["Too many sign-in attempts. Please try again in 15 minutes.", dictionary.ar.errRateLimitedSignIn15],
    ["Too many accounts created from this address. Please try again later.", dictionary.ar.errRateLimitedRegister],
    ["Too many scans. Please wait a moment before trying again.", dictionary.ar.errRateLimitedScans],
    ["Too many reset requests. Please try again in 15 minutes.", dictionary.ar.errRateLimitedResetRequests],
  ] as const;
  for (const [message, expected] of cases) {
    assert.equal(translateServerError("ar", message), expected);
    assert.doesNotMatch(expected, /[A-Za-z]/);
  }
});

test("goals and route failures are translated too", () => {
  assert.equal(
    translateServerError("ar", "Goals already exist for this account, use update instead"),
    dictionary.ar.errGoalsAlreadyExist,
  );
  assert.equal(translateServerError("ar", "Route not found"), dictionary.ar.errRouteNotFound);
});

test("unknown messages fall back to a generic Arabic error instead of leaking English", () => {
  const translated = translateServerError("ar", "Some brand new upstream failure");
  assert.equal(translated, dictionary.ar.errUnknown);
  assert.doesNotMatch(translated, /[A-Za-z]/);
});

test("prototype keys are not treated as server messages", () => {
  assert.equal(translateServerError("ar", "toString"), dictionary.ar.errUnknown);
  assert.equal(translateServerError("ar", "constructor"), dictionary.ar.errUnknown);
});

test("a missing message uses the caller's fallback key", () => {
  assert.equal(
    translateServerError("ar", undefined, "unableToDeleteMeal"),
    dictionary.ar.unableToDeleteMeal,
  );
  assert.equal(
    translateServerError("en", null, "unableToUpdateMeal"),
    dictionary.en.unableToUpdateMeal,
  );
});
