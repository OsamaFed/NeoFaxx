import type { Page } from "@playwright/test";

const API = process.env.PW_API_URL ?? "http://localhost:8080";

/** Resolve identity in the test runner; the frontend has no /api/auth/me route. */
export async function getAccountId(token: string): Promise<string> {
  const response = await fetch(`${API}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`cannot resolve test account: ${response.status}`);
  const body = await response.json();
  const id = body?.data?.id;
  if (typeof id !== "number" && typeof id !== "string") {
    throw new Error("test account profile has no id");
  }
  return String(id);
}

/**
 * The guided tour is a first-visit modal. Browser specs for other features
 * should start with it already dismissed so an unrelated change to the tour
 * cannot block their clicks. Specs that test the tour itself must not call this.
 */
export async function markTourDone(page: Page, token: string): Promise<void> {
  const userId = await getAccountId(token);
  // Callers register this on about:blank, before signing in. Seed before app
  // hydration on every document, but only for this account; never suppress all users.
  await page.addInitScript((id) => {
    window.localStorage.setItem(`neofax.tour.v1.${encodeURIComponent(id)}.done`, "1");
  }, userId);
}
