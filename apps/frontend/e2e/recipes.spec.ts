import { expect, test, type Page } from "@playwright/test";
import { markTourDone } from "./helpers";

// Real browser tests against the running app. Each run registers a throwaway
// account through the API, signs in through the UI, and drives the recipe
// screens. Nothing here mocks the app: the assertions read the rendered DOM.

const API = process.env.PW_API_URL ?? "http://localhost:8080";

// Google Identity Services assets. The configured client ID only allows its
// deployed origin, so these abort on localhost. This is environment config, not
// app behavior, and is the only traffic excluded from the error assertions.
const isGoogleIdentity = (url: string) =>
  /accounts\.google\.com|ssl\.gstatic\.com|apis\.google\.com\/js\/platform/i.test(url);

type Account = { email: string; password: string; token: string; refreshToken: string };

// Register is rate limited to 5 accounts per 15 minutes per address, so the
// suite reuses one account: it registers on first use and logs in afterwards.
// PW_EMAIL / PW_PASSWORD override the identity.
const EMAIL = process.env.PW_EMAIL ?? "pw-e2e@example.test";
const PASSWORD = process.env.PW_PASSWORD ?? "TestPassw0rd!2026";

async function createAccount(): Promise<Account> {
  const register = await fetch(`${API}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Macros must agree with calories within the backend's 2% rule:
    // 150*4 + 200*4 + 60*9 = 1940 kcal.
    body: JSON.stringify({ name: "PW Tester", email: EMAIL, password: PASSWORD, calories: 1940, protein: 150, carbs: 200, fat: 60 }),
  });

  if (register.ok) {
    const body = (await register.json()) as { data: { token: string; refreshToken: string } };
    return { email: EMAIL, password: PASSWORD, token: body.data.token, refreshToken: body.data.refreshToken };
  }

  // Already registered (or rate limited): sign in instead.
  const login = await fetch(`${API}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!login.ok) {
    throw new Error(`cannot obtain test account: register=${register.status} login=${login.status} ${await login.text()}`);
  }
  const body = (await login.json()) as { data: { token: string; refreshToken: string } };
  return { email: EMAIL, password: PASSWORD, token: body.data.token, refreshToken: body.data.refreshToken };
}

// Sign in through the real form so the app sets its own httpOnly cookies.
async function signIn(page: Page, account: Account) {
  await markTourDone(page, account.token);
  await page.goto("/login");
  await page.fill("#email", account.email);
  await page.fill("#password", account.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

async function deleteAccount(account: Account) {
  await fetch(`${API}/api/auth/me`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.token}` },
    body: JSON.stringify({ currentPassword: account.password }),
  }).catch(() => {});
}

test.describe("recipe lifecycle in a real browser", () => {
  let account: Account;

  test.beforeAll(async () => {
    account = await createAccount();
  });

  // The account is reused across runs, so it is deliberately left in place;
  // deleting it would re-consume the register budget on the next run. Remove it
  // with PW_CLEANUP=1 when tearing the environment down.
  test.afterAll(async () => {
    if (process.env.PW_CLEANUP === "1") await deleteAccount(account);
  });

  test("create, save, view and edit a recipe", async ({ page }) => {
    // Unique per run so assertions are unambiguous and reruns do not collide
    // with recipes left by an earlier run.
    const recipeName = `PW Recipe ${Date.now()}`;
    const renamed = `${recipeName} Renamed`;
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const text = msg.text();
      // The configured Google client ID only allows its deployed origin, so
      // loading the GSI script on localhost logs a 403. That is environment
      // config, not app behavior. The 403 exemption is scoped to Google's
      // origins via the console message location, so a 403 from our own API
      // still fails the test.
      if (/GSI_LOGGER|accounts\.google\.com|gsi\/client|gstatic/i.test(text)) return;
      const fromGoogleOrigin = /accounts\.google\.com|gstatic\.com|googleusercontent\.com/i.test(
        msg.location().url
      );
      if (fromGoogleOrigin && /Failed to load resource.*403/.test(text)) return;
      consoleErrors.push(text);
    });
    page.on("requestfailed", (req) => {
      // Same GSI origin restriction as above: its button iframe and the
      // gstatic chunks it pulls abort on localhost.
      if (isGoogleIdentity(req.url())) return;
      // Next aborts in-flight RSC prefetches on navigation. That is expected
      // browser behavior, not a failed app request.
      if (/[?&]_rsc=/.test(req.url()) && req.failure()?.errorText === "net::ERR_ABORTED") return;
      // The browser can cancel a pending icon fetch on a fast redirect too.
      if (/\/icon-[^/]+\.png$/.test(req.url()) && req.failure()?.errorText === "net::ERR_ABORTED") return;
      failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`);
    });

    await signIn(page, account);

    // --- create ---
    await page.goto("/recipes/new");
    await expect(page.locator("#recipe-builder")).toBeVisible();

    await page.fill("#recipe-name", recipeName);
    // The add-ingredient button has no id; it is the dashed outline button in
    // the ingredients section.
    await page.getByRole("button", { name: /add ingredient/i }).click();
    // "Add ingredient" opens a source picker (Manual / Quick add / Barcode /
    // Photo); the manual editor form only renders after choosing Manual.
    await page.getByRole("button", { name: /^manual$/i }).click();
    await expect(page.locator("#ingredient-name")).toBeVisible();
    await page.fill("#ingredient-name", "Chicken");
    await page.fill("#ingredient-quantity", "200");
    await page.fill("#ingredient-calories", "330");
    await page.fill("#ingredient-protein", "62");
    await page.fill("#ingredient-carbs", "0");
    await page.fill("#ingredient-fat", "7");
    await page.getByRole("button", { name: /^add to meal$|^add to recipe$/i }).click();
    await expect(page.locator("#recipe-builder")).toContainText("Chicken");

    // --- save ---
    await page.click('button[value="save"]');
    await expect(page).toHaveURL(/\/recipes/, { timeout: 30_000 });

    // --- view in the library ---
    await expect(page.getByText(recipeName).first()).toBeVisible({ timeout: 20_000 });

    // --- open the edit screen ---
    // The card title is not a link; editing goes through the "Edit recipe" link.
    await page.getByRole("link", { name: /edit recipe/i }).first().click();
    await page.waitForURL(/\/recipes\/\d+\/edit/, { timeout: 30_000 });
    await expect(page.locator("#recipe-name")).toHaveValue(recipeName);

    // --- edit and save ---
    await page.fill("#recipe-name", renamed);
    await page.click('button[value="save"]');
    await page.waitForURL(/\/recipes/, { timeout: 30_000 });
    await expect(page.getByText(renamed).first()).toBeVisible({ timeout: 20_000 });

    // --- delete the recipe this run created, so the library stays clean ---
    const card = page.locator("li", { hasText: renamed }).first();
    await card.getByRole("button", { name: /delete recipe/i }).click();
    await card.getByRole("button", { name: /^delete$|confirm delete/i }).click();
    await expect(page.getByText(renamed)).toHaveCount(0, { timeout: 20_000 });

    expect(consoleErrors, `console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
    expect(failedRequests, `failed requests:\n${failedRequests.join("\n")}`).toEqual([]);
  });

  test("Arabic renders RTL with translated recipe copy", async ({ page }) => {
    await signIn(page, account);
    await page.goto("/recipes/new");

    // Switch to Arabic through the real toggle (its label is "Switch to Arabic").
    await page.getByRole("button", { name: /switch to arabic|التبديل إلى الإنجليزية/i }).first().click();
    await page.waitForFunction(() => document.documentElement.lang === "ar", null, { timeout: 15_000 });

    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    const body = await page.locator("body").innerText();
    // The recipe feature must say وصفة, and must not contain the old phrasing.
    expect(body).toContain("وصفة");
    expect(body).not.toContain("مرة ثانية");
    // No untranslated keys or broken values leaked into the rendered copy.
    expect(body).not.toContain("undefined");
    expect(body).not.toContain("[object Object]");
    // Arabic copy must not render as raw latin placeholders or tofu boxes.
    expect(body).not.toMatch(/\uFFFD/);
  });

  test("English renders LTR with English recipe copy", async ({ page }) => {
    await signIn(page, account);
    await page.goto("/recipes/new");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("body")).toContainText("Meal name");
  });
});
