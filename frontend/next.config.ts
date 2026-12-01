import type { NextConfig } from "next";

const backendInternalUrl = process.env.BACKEND_INTERNAL_URL ?? process.env.API_URL ?? "https://neofaxfullstack.onrender.com";

// Comma-separated hostnames with optional ports, without protocols or wildcards.
const configuredOrigins = (process.env.NEXT_PUBLIC_ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const defaultOrigins = ["neofaxx.vercel.app"];

const nextConfig: NextConfig = {
  async headers() {
    // Vercel already redirects HTTP to HTTPS for deployed frontends; these
    // headers harden the HTTPS responses (the API sets the same values).
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cross-Origin-Resource-Policy", value: "same-site" },
        ],
      },
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendInternalUrl}/api/:path*` }];
  },
  experimental: {
    agentUpgrade: "security",
    // Browser-only reuse. Date changes explicitly invalidate the Router Cache;
    // server API reads remain no-store and writes revalidate their affected views.
    staleTimes: {
      dynamic: 180,
    },
    serverActions: {
      bodySizeLimit: "10mb",
      allowedOrigins: [...configuredOrigins, ...defaultOrigins],
    },
  },
};

export default nextConfig;
