"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

// URLs can contain auth redirect parameters or private recipe identifiers.
function sanitizeEvent<T extends { url: string }>(event: T): T {
  const url = new URL(event.url);
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/^(\/recipes\/)[^/]+(\/edit)\/?$/, "$1[id]$2");
  return { ...event, url: url.href };
}

export function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={sanitizeEvent} />
      <SpeedInsights beforeSend={sanitizeEvent} />
    </>
  );
}
