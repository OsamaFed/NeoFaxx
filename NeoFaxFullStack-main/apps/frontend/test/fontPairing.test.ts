import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// Guards the bilingual type pairing. The display face is chosen to match
// Thmanyah's metrics, so a swap back to something heavier or shorter (or a
// stale reference left behind by a swap) fails here instead of shipping.

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

test("the display face is Literata everywhere it is declared", () => {
  assert.match(css, /--font-display:\s*"Literata Variable"/);
  assert.match(css, /:is\(h1, h2, h3, h4\)[^{]*\{\s*font-family:\s*"Literata Variable"/);
  assert.match(css, /\.font-serif-text \{\s*font-family:\s*"Literata Variable"/);
});

test("no Fraunces reference survives in the stylesheet or the layout", () => {
  // The comment may mention it as history; the declarations may not.
  const declarations = css
    .split("\n")
    .filter((line) => !line.trim().startsWith("*") && !line.trim().startsWith("/*"))
    .join("\n");
  assert.doesNotMatch(declarations, /Fraunces Variable/);
  assert.doesNotMatch(layout, /fraunces/);
});

test("the display face is loaded and the old one is not a dependency", () => {
  assert.match(layout, /@fontsource-variable\/literata/);
  assert.ok(pkg.dependencies["@fontsource-variable/literata"]);
  assert.equal(pkg.dependencies["@fontsource-variable/fraunces"], undefined);
});

test("heading weight is pinned, since the variable default is not the design intent", () => {
  // Literata's wght axis defaults to 400; headings set 500 explicitly.
  assert.match(css, /font-variation-settings:\s*"wght"\s*500/);
});

test("the sans stack keeps Inter for UI text", () => {
  assert.match(css, /--font-sans:\s*"Inter Variable"/);
  assert.match(layout, /@fontsource-variable\/inter/);
});

test("Supreme is loaded and scoped to English LTR UI text only", () => {
  assert.match(
    css,
    /@font-face\s*\{[^}]*font-family:\s*"Supreme Variable"[^}]*url\("\/fonts\/supreme\/Supreme-Variable\.woff2"\)/,
  );
  assert.match(css, /html\[dir="ltr"\][\s\S]{0,200}font-family:\s*"Supreme Variable"/);
  // The Arabic path must not fall through to the English face.
  assert.doesNotMatch(css, /html\[dir="rtl"\][\s\S]{0,300}Supreme Variable/);
  assert.ok(
    existsSync(new URL("../public/fonts/supreme/Supreme-Variable.woff2", import.meta.url)),
  );
});

test("Thmanyah still owns the RTL stack, including its own Latin", () => {
  // Thmanyah ships Latin glyphs, so it must come first in the `ar` stack;
  // Inter is only the fallback for symbols Thmanyah lacks.
  assert.match(css, /html\[dir="rtl"\][\s\S]{0,200}font-family:\s*"thmanyah sans"/);
  assert.match(
    css,
    /html\[dir="rtl"\][\s\S]{0,200}font-family:\s*"thmanyah sans",\s*"Inter Variable"/,
  );
});
