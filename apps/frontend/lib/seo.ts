import type { Metadata } from "next";
import { t } from "./i18n/dictionary/index.ts";

// Prefer the custom domain; Vercel's production domain is stable across previews.
export const siteUrl = new URL(
  process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://neofaxx.vercel.app"),
);

// 1200×630 is the size every link-preview crawler crops least: Facebook,
// WhatsApp, Telegram, LinkedIn, X, Discord, Slack and iMessage all read these.
export function shareImagePath(locale: "en" | "ar") {
  return locale === "ar" ? "/og/neofax-ar.jpg" : "/og/neofax-en.jpg";
}

export const SITE_NAME = "NeoFax";

// Shared across every page. Kept as a constant so the root layout and each
// page describe the same site to crawlers.
export const SEO_KEYWORDS = [
  "meal tracker",
  "nutrition tracker",
  "calorie counter",
  "macro tracker",
  "food scanner",
  "barcode scanner",
  "nutrition label scanner",
  "meal logging",
  "healthy eating",
  "NeoFax",
];

export function absoluteUrl(path: string) {
  return new URL(path, siteUrl).href;
}

export function publicMetadata(
  path: string,
  title: string,
  description: string,
  locale: "en" | "ar",
): Metadata {
  const image = shareImagePath(locale);
  const imageAlt = t(locale, "shareImageAlt");

  return {
    metadataBase: siteUrl,
    title,
    description,
    keywords: SEO_KEYWORDS,
    alternates: { canonical: absoluteUrl(path) },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      url: absoluteUrl(path),
      locale: locale === "ar" ? "ar" : "en_US",
      images: [{ url: image, width: 1200, height: 630, type: "image/jpeg", alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: image, alt: imageAlt }],
    },
  };
}
