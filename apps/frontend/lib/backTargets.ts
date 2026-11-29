type BackRule = {
  match: string | RegExp;
  /** Where the control goes. null hides it (the route is a tab root). */
  to: string | null;
};

// Signed-out routes. These are the only ones allowed to point at "/".
const PUBLIC_BACK_RULES: BackRule[] = [
  { match: "/", to: null },
  { match: "/login", to: "/" },
  { match: "/register", to: "/" },
  { match: "/contact", to: "/" },
  { match: "/privacy", to: "/" },
  { match: "/terms", to: "/" },
  { match: "/faq", to: "/" },
  { match: "/onboarding/experience", to: "/" },
  { match: "/onboarding/calculator", to: "/onboarding/experience" },
  { match: "/onboarding/goals", to: "/onboarding/experience" },
];

// Add explicit back targets here for new (app) pages; null hides the control.
const APP_BACK_RULES: BackRule[] = [
  { match: "/dashboard", to: null },
  { match: "/meals", to: null },
  { match: "/account", to: null },
  { match: "/goals", to: "/account" },
  { match: "/meals/add", to: "/meals" },
  { match: "/meals/history", to: "/meals" },
  { match: "/recipes", to: "/meals" },
  { match: "/recipes/new", to: "/recipes" },
  { match: /^\/recipes\/[^/]+\/edit$/, to: "/recipes" },
];

export const APP_ROUTE_PREFIXES = ["/dashboard", "/goals", "/account", "/meals", "/recipes"];

export function isAppRoute(pathname: string): boolean {
  return APP_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function findRule(rules: BackRule[], pathname: string): BackRule | undefined {
  return rules.find((rule) =>
    typeof rule.match === "string" ? rule.match === pathname : rule.match.test(pathname)
  );
}

/** The /meals?from=&to= analysis view is not a tab root despite its pathname. */
export function backHrefFor(pathname: string, isMealsRange = false): string | null {
  if (isMealsRange) return "/dashboard";

  const appRule = findRule(APP_BACK_RULES, pathname);
  if (appRule) return appRule.to;

  const publicRule = findRule(PUBLIC_BACK_RULES, pathname);
  if (publicRule) return publicRule.to;

  // Unlisted app routes must not fall back to the signed-out landing page.
  if (isAppRoute(pathname)) return "/dashboard";

  return "/";
}
