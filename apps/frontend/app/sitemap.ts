import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// Only public, indexable pages belong here. Authenticated app screens and
// onboarding are intentionally excluded: they require a session and carry no
// search value. Keep the dates in one place so they are easy to bump when a
// page changes materially.
const PUBLIC_PAGES: { path: string; lastModified: Date; changeFrequency: "weekly" | "monthly" | "yearly"; priority: number }[] = [
  { path: "/", lastModified: new Date("2026-11-26"), changeFrequency: "weekly", priority: 1 },
  { path: "/faq", lastModified: new Date("2026-11-28"), changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", lastModified: new Date("2026-11-26"), changeFrequency: "yearly", priority: 0.5 },
  { path: "/privacy", lastModified: new Date("2026-11-26"), changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", lastModified: new Date("2026-11-28"), changeFrequency: "yearly", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  if (process.env.VERCEL_ENV === "preview") return [];

  return PUBLIC_PAGES.map(({ path, lastModified, changeFrequency, priority }) => ({
    url: absoluteUrl(path),
    lastModified,
    changeFrequency,
    priority,
  }));
}
