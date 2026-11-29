import { expect, test } from "@playwright/test";
import { localizeDigits, t } from "../lib/i18n/dictionary";

for (const locale of ["en", "ar"] as const) {
  test.describe(`homepage first paint (${locale})`, () => {
    test.use({ javaScriptEnabled: false });

    test("content and navigation are usable before hydration", async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "locale", value: locale, url: baseURL! }]);
      await page.goto("/");

      await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      const heading = page.getByRole("heading", { level: 1 });
      await expect(heading).toHaveText(t(locale, "heroTitle"));
      await expect(heading).toHaveCSS("opacity", "1");
      await expect(page.getByText(t(locale, "heroSubtitle"), { exact: true })).toHaveCSS("opacity", "1");
      await expect(page.getByText(localizeDigits(850, locale), { exact: true })).toBeVisible();

      const start = page.getByRole("link", { name: t(locale, "getStarted"), exact: true }).first();
      await expect(start).toHaveAttribute("href", "/onboarding/experience");
      expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await start.click();
      await expect(page).toHaveURL(/\/onboarding\/experience$/);
    });
  });
}

test("language switching updates server-rendered homepage content", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: t("en", "switchLanguage") }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t("ar", "heroTitle"));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: t("ar", "switchLanguage") }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t("en", "heroTitle"));
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("notifications load when navigating away from the landing page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-slot="toast-viewport"]')).toHaveCount(0);
  await page.locator('main a[href="/login"]').first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('[data-slot="toast-viewport"]')).toHaveCount(1);
});

test("locale survives crossing between the landing and full shells", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: t("en", "switchLanguage") }).click();
  await page.locator('main a[href="/login"]').first().click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: t("ar", "loginTitle") })).toBeVisible();
  await expect(page.getByRole("button", { name: t("ar", "switchLanguage") })).toBeVisible();

  await page.getByRole("button", { name: t("ar", "switchLanguage") }).click();
  await page.getByRole("link", { name: t("ar", "appName"), exact: true }).first().click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(t("en", "heroTitle"));
  await expect(page.getByRole("button", { name: t("en", "switchLanguage") })).toBeVisible();
});
