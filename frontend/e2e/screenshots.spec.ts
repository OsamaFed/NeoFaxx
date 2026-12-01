import { test } from "@playwright/test";
import { markTourDone } from "./helpers";

// Captures the recipe screens in both languages at each viewport so the
// rendered interface can be inspected, not just asserted on.

const API = process.env.PW_API_URL ?? "http://localhost:8080";
const EMAIL = process.env.PW_EMAIL ?? "pw-e2e@example.test";
const PASSWORD = process.env.PW_PASSWORD ?? "TestPassw0rd!2026";

async function login(): Promise<{ token: string }> {
  const res = await fetch(`${API}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login failed: ${res.status}`);
  const body = (await res.json()) as { data: { token: string } };
  return { token: body.data.token };
}

test("capture recipe screens in both languages", async ({ page }, testInfo) => {
  const { token } = await login();
  const viewport = testInfo.project.name;

  await markTourDone(page, token);
  await page.goto("/login");
  await page.fill("#email", EMAIL);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });

  // English / LTR
  await page.goto("/recipes/new");
  await page.waitForSelector("#recipe-builder");
  await page.screenshot({ path: `screenshots/${viewport}-en-new-recipe.png`, fullPage: true });

  await page.goto("/recipes");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `screenshots/${viewport}-en-library.png`, fullPage: true });

  // Arabic / RTL
  await page.getByRole("button", { name: /switch to arabic/i }).first().click();
  await page.waitForFunction(() => document.documentElement.lang === "ar", null, { timeout: 15_000 });

  await page.goto("/recipes/new");
  await page.waitForSelector("#recipe-builder");
  await page.screenshot({ path: `screenshots/${viewport}-ar-new-recipe.png`, fullPage: true });

  await page.goto("/recipes");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `screenshots/${viewport}-ar-library.png`, fullPage: true });

  // The ingredient editor sheet, in Arabic.
  await page.goto("/recipes/new");
  await page.waitForSelector("#recipe-builder");
  await page.getByRole("button", { name: /إضافة مكوّن/i }).click();
  await page.getByRole("button", { name: /^يدوي$|manual/i }).click();
  await page.waitForSelector("#ingredient-name");
  await page.screenshot({ path: `screenshots/${viewport}-ar-ingredient-editor.png`, fullPage: true });

  // Sanity: the token works, so the session is genuinely authenticated.
  const me = await fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!me.ok) throw new Error(`session check failed: ${me.status}`);
});
