import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { NextRequest, NextResponse } from "next/server.js";
import * as constants from "../lib/server/sessionConstants.ts";

const require = createRequire(import.meta.url);
const source = readFileSync(new URL("../proxy.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const exports = {} as typeof import("../proxy.ts");
runInNewContext(outputText, {
  exports, URL, Headers,
  require: (id: string) => id === "next/server" ? { NextResponse }
    : id === "@/lib/server/sessionConstants" ? { ...constants, apiBaseUrl: () => "https://api.test/api" }
    : id === "@/lib/server/authRefresh" ? {} : require(id),
});

test("the homepage is included in session routing", () => {
  assert.ok(exports.config.matcher.includes("/"));
});

for (const cookie of ["", `${constants.ACCESS_TOKEN_COOKIE}=access`, `${constants.REFRESH_TOKEN_COOKIE}=refresh`]) {
  test(`homepage routes returning sessions to dashboard: ${cookie || "guest"}`, async () => {
    const response = await exports.proxy(new NextRequest("https://neofax.test/", { headers: { cookie } }));
    if (cookie) {
      assert.equal(response.status, 307);
      assert.equal(response.headers.get("location"), "https://neofax.test/dashboard");
      assert.equal(response.headers.get("cache-control"), "no-store");
    } else {
      assert.equal(response.headers.get("location"), null);
    }
  });
}
