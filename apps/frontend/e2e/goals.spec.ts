import { expect, test, type Page } from "@playwright/test";
import { markTourDone } from "./helpers";

// Real-browser coverage for the two new ways to set goals. Accounts are
// created through the API, but every goal change below goes through the real
// forms and Server Actions; the API is used only to prepare and inspect state.

const API = process.env.PW_API_URL ?? "http://localhost:8080";
// Registration is rate limited, so reuse the account created by recipes.spec.ts.
const EMAIL = process.env.PW_EMAIL ?? "pw-e2e@example.test";
const PASSWORD = process.env.PW_PASSWORD ?? "TestPassw0rd!2026";

type Account = { email: string; password: string; token: string };

type GoalsResponse = {
  // PostgreSQL NUMERIC comes back as a string; compare the numbers below.
  data?: { calories: number; protein: number | string; carbs: number | string; fat: number | string };
};

async function ensureAccount(): Promise<Account> {
  const register = await fetch(`${API}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "PW Goals Tester",
      email: EMAIL,
      password: PASSWORD,
      calories: 1940,
      protein: 150,
      carbs: 200,
      fat: 60,
    }),
  });

  const response = register.ok
    ? register
    : await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
      });

  if (!response.ok) {
    throw new Error(`cannot obtain goals account: register=${register.status} login=${response.status}`);
  }
  const body = (await response.json()) as { data: { token: string } };
  return { email: EMAIL, password: PASSWORD, token: body.data.token };
}

async function signIn(page: Page, account: Account) {
  await markTourDone(page, account.token);
  await page.goto("/login");
  await page.fill("#email", account.email);
  await page.fill("#password", account.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

async function readGoals(account: Account) {
  const response = await fetch(`${API}/api/goals`, {
    headers: { Authorization: `Bearer ${account.token}` },
  });
  expect(response.ok, `goals read failed: ${response.status}`).toBeTruthy();
  const body = (await response.json()) as GoalsResponse;
  return body.data;
}

function expectGoals(
  goals: Awaited<ReturnType<typeof readGoals>>,
  expected: { calories: number; protein: number; carbs: number; fat: number },
) {
  expect(goals).toBeTruthy();
  expect(Number(goals?.calories)).toBe(expected.calories);
  expect(Number(goals?.protein)).toBe(expected.protein);
  expect(Number(goals?.carbs)).toBe(expected.carbs);
  expect(Number(goals?.fat)).toBe(expected.fat);
}

test.describe("goal setup in a real browser", () => {
  let account: Account;

  test.beforeAll(async () => {
    account = await ensureAccount();
  });

  test("the default-goals option saves the 2000 kcal preset", async ({ page }) => {
    await signIn(page, account);
    await page.goto("/onboarding/experience");

    await page.getByRole("button", { name: /use default goals/i }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 });

    expectGoals(await readGoals(account), {
      calories: 2000,
      protein: 150,
      carbs: 200,
      fat: 67,
    });
  });

  test("the goals-page calculator fills and saves calculated goals", async ({ page }) => {
    await signIn(page, account);
    await page.goto("/goals");

    await page.getByRole("button", { name: "Calculate my goals" }).click();
    await page.fill("#calcWeightKg", "80");
    await page.fill("#calcHeightCm", "180");
    await page.fill("#calcAge", "30");
    await page.locator("#calcGender").selectOption("male");
    await page.locator("#calcActivityLevel").selectOption("moderate");
    await page.getByRole("button", { name: "Calculate", exact: true }).click();

    const tdeeCard = page.getByText("TDEE", { exact: true }).locator("..");
    await expect(tdeeCard).toBeVisible();
    const tdee = Number((await tdeeCard.innerText()).match(/\d+/)?.[0]);
    expect(tdee).toBeGreaterThan(0);

    await page.getByRole("button", { name: /high protein/i }).click();
    await page.getByRole("button", { name: "Use these goals" }).click();

    await expect(page.getByRole("button", { name: "Use these goals" })).toHaveCount(0);
    await expect(page.locator("#calories")).toHaveValue(String(tdee));
    await expect(page.locator('input[name="protein"]')).toHaveValue(String(Math.round((tdee * 0.4) / 4)));
    await expect(page.locator('input[name="carbs"]')).toHaveValue(String(Math.round((tdee * 0.4) / 4)));
    await expect(page.locator('input[name="fat"]')).toHaveValue(String(Math.round((tdee * 0.2) / 9)));

    await page.getByRole("button", { name: "Save goals" }).click();
    await expect(page.getByText("Goals saved.")).toBeVisible();
    expectGoals(await readGoals(account), {
      calories: tdee,
      protein: Math.round((tdee * 0.4) / 4),
      carbs: Math.round((tdee * 0.4) / 4),
      fat: Math.round((tdee * 0.2) / 9),
    });
  });
});
