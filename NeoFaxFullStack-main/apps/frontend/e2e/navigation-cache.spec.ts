import { expect, test, type Page } from "@playwright/test";
import { markTourDone } from "./helpers";

// Run against `next build && next start`, not next dev: dynamic staleTimes
// and production prefetch/cache reuse are the behavior under test. No mocked
// RSC or API responses. PW_CACHE_EMAIL should name a disposable test account.
const API = process.env.PW_API_URL ?? "http://localhost:8080";
const EMAIL = process.env.PW_CACHE_EMAIL ?? "pw-cache-e2e@example.test";
const PASSWORD = process.env.PW_PASSWORD ?? "TestPassw0rd!2026";
type Account = { email: string; token: string };

async function account(email: string): Promise<Account> {
  const register = await fetch(`${API}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Cache tester", email, password: PASSWORD, calories: 1940, protein: 150, carbs: 200, fat: 60 }),
  });
  const response = register.ok ? register : await fetch(`${API}/api/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  expect(response.ok, `test account setup: ${response.status}`).toBeTruthy();
  const body = await response.json();
  return { email, token: body.data.token };
}

async function signIn(page: Page, user: Account) {
  await markTourDone(page, user.token);
  await page.goto("/login");
  await page.locator("#email").fill(user.email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/dashboard$/);
  await expect(page.locator('[data-tour="daily-stats"]')).toBeVisible();
}

async function tab(page: Page, href: string) {
  await page.locator(`nav a[href="${href}"]`).click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
}

// A bounded quiet window is intentional: the assertions prove the absence of
// an RSC request, including delayed effect-triggered refresh loops.
async function settle(page: Page) { await page.waitForTimeout(750); }

test("warm tab cache, query-aware retaps, selected-date and successful-write invalidation", async ({ page }) => {
  const user = await account(EMAIL);
  const today = new Date().toLocaleDateString("en-CA");
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toLocaleDateString("en-CA");
  const name = `Cache write ${Date.now()}`;
  const created = await fetch(`${API}/api/meals`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
    body: JSON.stringify({ name, date: today, calories: 100, protein: 25, carbs: 0, fat: 0 }),
  });
  expect(created.ok).toBeTruthy();
  await signIn(page, user);
  const requests: string[] = [];
  page.on("request", (request) => {
    const headers = request.headers();
    if (request.method() === "GET" && headers.rsc === "1" && headers["next-router-prefetch"] !== "1") {
      requests.push(request.url());
    }
  });
  await tab(page, "/meals");
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await settle(page);
  requests.length = 0;
  for (let i = 0; i < 2; i++) {
    await tab(page, "/dashboard");
    await tab(page, "/dashboard"); // active retap
    await tab(page, "/meals");
    await tab(page, "/meals");
  }
  await settle(page);
  expect(requests, "warm ordinary navigation and active taps must reuse cached pages").toEqual([]);

  await page.locator('input[type="date"]').fill(yesterday);
  await expect(page).toHaveURL(new RegExp(`date=${yesterday}$`));
  await expect(page.locator('input[type="date"]')).toHaveValue(yesterday);
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  await settle(page);
  requests.length = 0;
  await tab(page, "/dashboard");
  await expect(page.locator("main h2").first()).not.toHaveText("Today");
  expect(requests.length, "the old cookie-dependent dashboard must be invalidated").toBeGreaterThan(0);
  await tab(page, "/meals");
  await expect(page.locator('input[type="date"]')).toHaveValue(yesterday);
  await page.getByRole("link", { name: "Back to today", exact: true }).click();
  await expect(page.locator('input[type="date"]')).toHaveValue(today);
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  // This highlighted tab must still remove ?date=, then a second tap is a no-op.
  await tab(page, "/meals");
  await settle(page);
  requests.length = 0;
  await tab(page, "/meals");
  await settle(page);
  expect(requests).toEqual([]);

  await tab(page, "/dashboard");
  const calories = page.locator('[data-tour="daily-stats"] > div').first();
  const before = await calories.innerText();
  await tab(page, "/meals");
  await page.getByText(name, { exact: true }).click();
  await page.getByRole("button", { name: "Delete meal", exact: true }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  await tab(page, "/dashboard");
  await expect(calories).not.toHaveText(before);
  await tab(page, "/meals");
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);
});

test("logout and login as another account cannot reuse the previous account's cached page", async ({ page }) => {
  const first = await account(EMAIL);
  const second = await account(EMAIL.replace("@", "+other@"));
  await markTourDone(page, second.token);
  await signIn(page, first);
  await tab(page, "/account");
  await expect(page.getByText(first.email, { exact: true })).toBeVisible();
  await tab(page, "/dashboard");
  await tab(page, "/account");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Log out", exact: true }).click();
  await page.waitForURL(/\/login$/);
  // Do not page.goto here: that would clear the Router Cache and hide a bug.
  await page.locator("#email").fill(second.email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/dashboard$/);
  await tab(page, "/account");
  await expect(page.getByText(second.email, { exact: true })).toBeVisible();
  await expect(page.getByText(first.email, { exact: true })).toHaveCount(0);
});

test("visible-tab midnight invalidates still-fresh cached days without focus or polling", async ({ page }) => {
  const user = await account(EMAIL);
  const beforeMidnight = new Date();
  beforeMidnight.setHours(23, 59, 0, 0);
  const tomorrow = new Date(beforeMidnight);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextDay = tomorrow.toLocaleDateString("en-CA");
  await page.clock.install({ time: beforeMidnight });
  await signIn(page, user);
  await tab(page, "/meals");
  await expect(page.locator('input[type="date"]')).toHaveValue(beforeMidnight.toLocaleDateString("en-CA"));
  await tab(page, "/dashboard");
  await settle(page);
  // The entire jump is shorter than staleTimes.dynamic (180s): expiration
  // alone cannot account for the new day rendered below.
  await page.clock.fastForward(61_000);
  await expect.poll(async () => {
    const cookies = await page.context().cookies();
    return cookies.find((cookie) => cookie.name === "selectedDate")?.value;
  }).toBe(`${nextDay}|${nextDay}`);
  await settle(page);
  await tab(page, "/meals");
  await expect(page.locator('input[type="date"]')).toHaveValue(nextDay);
});
