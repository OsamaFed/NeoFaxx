import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { isValidContactInput } from "../lib/validation/contactValidation.ts";

test("contact form validation rejects missing or oversized fields and accepts valid input", () => {
  const valid = { name: "Alex", email: "alex@example.com", message: "Hello" };

  assert.equal(isValidContactInput(valid), true);
  assert.equal(isValidContactInput({ ...valid, name: "" }), false);
  assert.equal(isValidContactInput({ ...valid, name: "x".repeat(101) }), false);
  assert.equal(isValidContactInput({ ...valid, email: "" }), false);
  assert.equal(isValidContactInput({ ...valid, email: "e".repeat(255) }), false);
  assert.equal(isValidContactInput({ ...valid, message: "" }), false);
  assert.equal(isValidContactInput({ ...valid, message: "x".repeat(2001) }), false);
});

test("the captcha and honeypot stay inside the page width", () => {
  const source = readFileSync(new URL("../components/contact/ContactForm.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

  assert.doesNotMatch(source, /-left-\[9999px\]/);
  assert.match(source, /aria-hidden="true" className="sr-only"/);
  assert.match(css, /\.contact-captcha \{[\s\S]*?--captcha-scale: 0\.75;[\s\S]*?width: calc\(302px \* var\(--captcha-scale\)\);[\s\S]*?height: calc\(76px \* var\(--captcha-scale\)\);/);
  assert.match(css, /\.contact-captcha > iframe:first-of-type \{[\s\S]*?transform: scale\(var\(--captcha-scale\)\);/);
});
