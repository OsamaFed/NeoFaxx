import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { t } from "../lib/i18n/dictionary/index.ts";

test("the global-error fallback keeps its copy in sync with the dictionary", () => {
  const source = readFileSync(new URL("../app/global-error.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /import \{[^}]*\bt\b[^}]*\} from "@\/lib\/i18n\/dictionary"/);

  for (const locale of ["en", "ar"] as const) {
    for (const [key, field] of [
      ["errorTitle", "title"],
      ["errorBody", "body"],
      ["retryButton", "button"],
    ] as const) {
      assert.ok(
        source.includes(`${field}: ${JSON.stringify(t(locale, key))}`),
        `${locale}.${key} must match the dictionary`,
      );
    }
  }
});
