"use server";

import { readSession, verifySession } from "@/lib/server/session";
import { setSessionCookie, deleteSessionCookie, getRefreshToken } from "@/lib/server/session";
import { ApiError, fetchApi, readApiData } from "@/lib/server/api";
import { toErrorMessage } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n/dictionary";
import { revalidatePaths } from "@/lib/server/actionHelpers";

type AuthState =
  | { success?: boolean; message?: string; messageKey?: TranslationKey }
  | undefined;

export type Profile = { id: number; name: string; email: string; hasPassword?: boolean };

export type ProfileActionState = {
  success?: boolean;
  message?: string;
  messageKey?: TranslationKey;
  verificationRequired?: boolean;
  pendingEmail?: string;
};

async function establishSession(tokens: { token: string; refreshToken: string }): Promise<"authenticated" | "rejected" | "unreachable"> {
  await setSessionCookie(tokens.token, tokens.refreshToken);
  const session = await verifySession();
  if (session === "rejected") {
    await deleteSessionCookie();
  }
  return session;
}

export async function login(prevState: AuthState, formData: FormData): Promise<AuthState> {
  const email = formData.get("email");
  const password = formData.get("password");

  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return { messageKey: "emailPasswordRequired" };
  }

  try {
    const response = await fetchApi("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    const data = await readApiData<{ token: string; refreshToken: string }>(response);

    const sessionEstablished = await establishSession({ token: data.token, refreshToken: data.refreshToken });
    if (sessionEstablished !== "authenticated") {
      return { messageKey: sessionEstablished === "unreachable" ? "sessionVerifyUnavailable" : "sessionVerifyFailed" };
    }

    return { success: true };
  } catch (error) {
    if (error instanceof Error) return { message: error.message };
    return { messageKey: "somethingWentWrong" };
  }
}

export async function register(prevState: AuthState, formData: FormData): Promise<AuthState> {
  const name = formData.get("name");
  const email = formData.get("email");
  const password = formData.get("password");

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    !name ||
    !email ||
    !password
  ) {
    return { messageKey: "nameEmailPasswordRequired" };
  }

  const body: Record<string, string | number> = { name, email, password };
  const calories = Number(formData.get("calories"));
  if (Number.isFinite(calories) && calories > 0) {
    // Calories are integers; preserve macro decimals to match the validated totals.
    body.calories = Math.round(calories);
    body.protein = Number(formData.get("protein")) || 0;
    body.carbs = Number(formData.get("carbs")) || 0;
    body.fat = Number(formData.get("fat")) || 0;
  }

  try {
    const response = await fetchApi("/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    });
    const data = await readApiData<{ token: string; refreshToken: string }>(response);

    const sessionEstablished = await establishSession({ token: data.token, refreshToken: data.refreshToken });
    if (sessionEstablished !== "authenticated") {
      return { messageKey: sessionEstablished === "unreachable" ? "sessionVerifyUnavailable" : "sessionVerifyFailed" };
    }

    return { success: true };
  } catch (error) {
    if (error instanceof Error) return { message: error.message };
    return { messageKey: "registrationFailed" };
  }
}

export async function signInWithGoogle(
  idToken: string, existingPassword?: string
): Promise<{ success: boolean; isNewUser?: boolean; linkPasswordRequired?: boolean; message?: string; messageKey?: TranslationKey }> {
  if (!idToken) {
    return { success: false, messageKey: "googleSignInFailed" };
  }

  try {
    const response = await fetchApi("/auth/google", {
      method: "POST",
      body: JSON.stringify({ idToken, existingPassword }),
    });
    const data = await readApiData<{ token: string; refreshToken: string; isNewUser: boolean }>(response);

    const sessionEstablished = await establishSession({ token: data.token, refreshToken: data.refreshToken });
    if (sessionEstablished !== "authenticated") {
      return { success: false, messageKey: sessionEstablished === "unreachable" ? "sessionVerifyUnavailable" : "sessionVerifyFailed" };
    }

    return { success: true, isNewUser: data.isNewUser === true };
  } catch (error) {
    if (error instanceof ApiError && (error.code === "GOOGLE_LINK_PASSWORD_REQUIRED" || error.code === "GOOGLE_LINK_PASSWORD_INVALID")) {
      return { success: false, linkPasswordRequired: true, messageKey: error.code === "GOOGLE_LINK_PASSWORD_INVALID" ? "googleLinkPasswordInvalid" : "googleLinkPasswordPrompt" };
    }
    if (error instanceof Error) return { success: false, message: error.message };
    return { success: false, messageKey: "googleSignInFailed" };
  }
}

export async function calculateCalories(
  prevState: { result?: { bmr: number; tdee: number }; message?: string; messageKey?: TranslationKey },
  formData: FormData
): Promise<{ result?: { bmr: number; tdee: number }; message?: string; messageKey?: TranslationKey }> {
  const body = {
    weightKg: Number(formData.get("weightKg")),
    heightCm: Number(formData.get("heightCm")),
    age: Number(formData.get("age")),
    gender: formData.get("gender"),
    activityLevel: formData.get("activityLevel"),
  };

  try {
    const response = await fetchApi("/goals/calculate-calories", {
      method: "POST",
      body: JSON.stringify(body),
    });
    const result = await readApiData<{ bmr: number; tdee: number }>(response);
    return { result };
  } catch (error) {
    if (error instanceof Error) return { message: error.message };
    return { messageKey: "unableToCalculateCalories" };
  }
}

export async function logout() {
  // The backend can revoke the refresh token only if logout supplies it.
  const refreshToken = await getRefreshToken();

  let revoked = false;
  try {
    const response = await fetchApi("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    revoked = response.ok;
  } catch (error) {
    console.error("Logout request failed:", error);
  }

  await deleteSessionCookie();
  return { success: true, revoked };
}

export async function getProfile(): Promise<Profile | null> {
  try {
    const response = await fetchApi("/auth/me");
    return await readApiData<Profile>(response);
  } catch {
    return null;
  }
}

// Unlike getProfile(), distinguishes guests from backend outages for redirect guards.
export async function getSessionStatus(): Promise<
  "authenticated" | "unauthenticated" | "unreachable" | "refreshable"
> {
  return (await readSession()).status;
}

export async function updateName(
  prevState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const newName = formData.get("newName");

  if (typeof newName !== "string" || newName.trim().length < 3) {
    return { messageKey: "nameMinLength" };
  }

  try {
    const response = await fetchApi("/auth/me", {
      method: "PATCH",
      body: JSON.stringify({ newName: newName.trim() }),
    });
    await readApiData(response);
    revalidatePaths(["/account"]);
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to update name") };
  }
}

export async function changeEmail(
  prevState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const newEmail = formData.get("newEmail");

  if (typeof newEmail !== "string" || !newEmail) {
    return { messageKey: "emailRequired" };
  }

  try {
    const response = await fetchApi("/auth/change-email", {
      method: "PATCH",
      body: JSON.stringify({ newEmail }),
    });
    const data = await readApiData<{ verificationRequired?: boolean }>(response);
    if (data.verificationRequired) {
      return { verificationRequired: true, pendingEmail: newEmail.trim().toLowerCase() };
    }
    revalidatePaths(["/account"]);
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to update email") };
  }
}

export async function confirmEmailChange(
  prevState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const code = formData.get("code");

  if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
    return { messageKey: "codeFormat" };
  }

  try {
    const response = await fetchApi("/auth/change-email/confirm", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
    await readApiData(response);
    revalidatePaths(["/account"]);
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to update email") };
  }
}

export async function changePassword(
  prevState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const currentPassword = formData.get("currentPassword");
  const newPassword = formData.get("newPassword");

  if (typeof currentPassword !== "string" || typeof newPassword !== "string" || !currentPassword || !newPassword) {
    return { messageKey: "currentNewPasswordRequired" };
  }

  try {
    const response = await fetchApi("/auth/change-password", {
      method: "PATCH",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    await readApiData(response);
    await deleteSessionCookie();
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to update password") };
  }
}

export async function deleteAccount(credential: {
  currentPassword?: string;
  confirmEmail?: string;
} = {}): Promise<ProfileActionState> {
  const { currentPassword, confirmEmail } = credential;
  if (
    (typeof currentPassword !== "string" || !currentPassword) &&
    (typeof confirmEmail !== "string" || !confirmEmail)
  ) {
    return { messageKey: "deleteConfirmationRequired" };
  }

  try {
    const response = await fetchApi("/auth/me", {
      method: "DELETE",
      body: JSON.stringify({
        ...(typeof currentPassword === "string" && currentPassword ? { currentPassword } : {}),
        ...(typeof confirmEmail === "string" && confirmEmail ? { confirmEmail } : {}),
      }),
    });
    await readApiData(response);
    await deleteSessionCookie();
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to delete account") };
  }
}

export type PasswordResetState = {
  success?: boolean;
  message?: string;
  messageKey?: TranslationKey;
  step?: "confirm";
};

type PasswordResetActionState = PasswordResetState | undefined;

export async function requestPasswordReset(
  prevState: PasswordResetActionState,
  formData: FormData
): Promise<PasswordResetActionState> {
  const email = formData.get("email");

  if (typeof email !== "string" || !email) {
    return { messageKey: "emailRequired" };
  }

  try {
    const response = await fetchApi("/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    await readApiData(response);
    return { success: true, step: "confirm" };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to send the code") };
  }
}

export async function confirmPasswordReset(
  prevState: PasswordResetActionState,
  formData: FormData
): Promise<PasswordResetActionState> {
  const email = formData.get("email");
  const code = formData.get("code");
  const newPassword = formData.get("newPassword");

  if (
    typeof email !== "string" ||
    !email ||
    typeof code !== "string" ||
    !code ||
    typeof newPassword !== "string" ||
    !newPassword
  ) {
    return { messageKey: "passwordResetRequired" };
  }

  if (!/^\d{6}$/.test(code)) {
    return { messageKey: "codeFormat" };
  }

  if (newPassword.length < 8) {
    return { messageKey: "newPasswordTooShort" };
  }

  try {
    const response = await fetchApi("/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify({ email, code, newPassword }),
    });
    await readApiData(response);
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to reset your password") };
  }
}
