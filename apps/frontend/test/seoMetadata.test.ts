import assert from "node:assert/strict";
import test from "node:test";

import { publicMetadata, shareImagePath } from "../lib/seo.ts";

type ShareImage = { url: string; width: number; height: number; alt?: string };

test("public pages expose a 1200x630 share card for each locale", () => {
  for (const locale of ["en", "ar"] as const) {
    const metadata = publicMetadata("/", "NeoFax", "Track meals", locale);
    const openGraph = metadata.openGraph as { images: ShareImage[] };
    const twitter = metadata.twitter as { card: string; images: ShareImage[] };
    const expected = shareImagePath(locale);

    assert.equal(expected, locale === "ar" ? "/og/neofax-ar.jpg" : "/og/neofax-en.jpg");
    assert.equal(openGraph.images.length, 1);
    assert.equal(openGraph.images[0].url, expected);
    assert.equal(openGraph.images[0].width, 1200);
    assert.equal(openGraph.images[0].height, 630);
    assert.ok(openGraph.images[0].alt);

    assert.equal(twitter.card, "summary_large_image");
    assert.equal(twitter.images[0].url, expected);
    assert.equal(twitter.images[0].alt, openGraph.images[0].alt);
  }
});
