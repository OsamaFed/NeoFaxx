import { expect, test, type Page } from "@playwright/test";
import { getAccountId, markTourDone } from "./helpers";

// Real-browser coverage for the first-visit guided tour. Like recipes.spec.ts
// it registers/logs into a throwaway account through the real API and signs in
// through the real form; nothing about the tour is mocked.

const API = process.env.PW_API_URL ?? "http://localhost:8080";
const EMAIL = process.env.PW_EMAIL ?? "pw-tour@example.test";
const PASSWORD = process.env.PW_PASSWORD ?? "TestPassw0rd!2026";

type Account = { email: string; password: string; id: string; token: string };

async function ensureAccount(email = EMAIL): Promise<Account> {
  const register = await fetch(`${API}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // 150*4 + 200*4 + 60*9 = 1940 kcal, so macros agree with calories.
    body: JSON.stringify({
      name: "PW Tour Tester",
      email,
      password: PASSWORD,
      calories: 1940,
      protein: 150,
      carbs: 200,
      fat: 60,
    }),
  });
  if (!register.ok && register.status !== 409 && register.status !== 429) {
    throw new Error(`cannot register tour account: ${register.status} ${await register.text()}`);
  }
  const response = register.ok ? register : await fetch(`${API}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!response.ok) throw new Error(`cannot sign in tour account: ${response.status}`);
  const { data } = await response.json();
  return { email, password: PASSWORD, token: data.token, id: await getAccountId(data.token) };
}

async function signIn(page: Page, account: Account) {
  await page.goto("/login");
  await page.fill("#email", account.email);
  await page.fill("#password", account.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

async function forgetTour(page: Page, account: Account) {
  await page.evaluate((id) => {
    const prefix = `neofax.tour.v1.${encodeURIComponent(id)}`;
    window.localStorage.removeItem(`${prefix}.done`);
    window.sessionStorage.removeItem(`${prefix}.step`);
    window.sessionStorage.removeItem(`${prefix}.paths`);
  }, account.id);
  await page.reload();
}

async function signOut(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Log out", exact: true }).click();
  await page.waitForURL(/\/login/);
}

test.describe("guided product tour", () => {
  let account: Account;

  test.beforeAll(async () => {
    account = await ensureAccount();
  });

  test("shows on first visit, walks between pages, and stops after skip", async ({ page }) => {
    await signIn(page, account);
    await forgetTour(page, account);

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Step 1 of 5");
    await expect(dialog).toContainText("Add a meal");

    await dialog.getByRole("button", { name: "Next" }).click();
    await page.waitForURL(/\/meals/);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Step 2 of 5");

    await dialog.getByRole("button", { name: "Skip tour" }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(dialog).toHaveCount(0);
  });

  test("Shift+Tab keeps focus inside the tour card", async ({ page }) => {
    await signIn(page, account);
    await forgetTour(page, account);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.evaluate(() => {
      (document.querySelector('[role="dialog"]') as HTMLElement | null)?.focus();
    });
    await page.keyboard.press("Shift+Tab");

    const focusStayed = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      return dialog?.contains(document.activeElement) ?? false;
    });
    expect(focusStayed).toBe(true);
  });

  test("the Account page can replay the tour", async ({ page }) => {
    await signIn(page, account);
    // Playwright gives each test a fresh context, so this starts from a first
    // visit; Replay must work from that state as well as after a skip.
    await page.goto("/account");
    await page.getByRole("button", { name: "Replay the tour" }).click();
    await page.waitForURL(/\/dashboard/);
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("completion and replay stay isolated when switching accounts in the same browser", async ({ page }) => {
    const second = await ensureAccount(process.env.PW_TOUR_SECOND_EMAIL ?? "pw-tour-second@example.test");
    expect(second.id).not.toBe(account.id);

    await signIn(page, account);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Step 1 of 5");
    await dialog.getByRole("button", { name: "Skip tour" }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(dialog).toHaveCount(0);
    await signOut(page);

    // Same page/context: neither cookies nor local/session storage are cleared.
    await signIn(page, second);
    await expect(dialog).toContainText("Step 1 of 5");
    await dialog.getByRole("button", { name: "Next" }).click();
    await page.waitForURL(/\/meals/);
    await expect(dialog).toContainText("Step 2 of 5");
    await dialog.getByRole("button", { name: "Skip tour" }).click();
    await signOut(page);

    await signIn(page, account);
    await expect(dialog).toHaveCount(0);
    await page.goto("/account");
    await page.getByRole("button", { name: "Replay the tour" }).click();
    await page.waitForURL(/\/dashboard/);
    await expect(dialog).toContainText("Step 1 of 5");
    await signOut(page);

    await signIn(page, second);
    await expect(dialog).toHaveCount(0);
    await signOut(page);
    await signIn(page, account);
    await expect(dialog).toContainText("Step 1 of 5");
  });

  test("other specs can dismiss only their account before the first navigation", async ({ page }) => {
    expect(page.url()).toBe("about:blank");
    await markTourDone(page, account.token);
    await signIn(page, account);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
