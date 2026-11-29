import assert from "node:assert/strict";
import test from "node:test";

import { dictionary } from "../lib/i18n/dictionary/index.ts";

function leafPaths(node: object, prefix = ""): string[] {
  return Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === "object"
      ? leafPaths(value, path)
      : [path];
  });
}

test("every copy key exists in both locales", () => {
  const en = new Set(leafPaths(dictionary.en));
  const ar = new Set(leafPaths(dictionary.ar));

  assert.deepEqual(
    [...en].filter((key) => !ar.has(key)).sort(),
    [],
    "English keys missing from Arabic",
  );
  assert.deepEqual(
    [...ar].filter((key) => !en.has(key)).sort(),
    [],
    "Arabic keys missing from English",
  );
});
