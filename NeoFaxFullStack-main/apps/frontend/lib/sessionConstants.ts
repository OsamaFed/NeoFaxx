// Keep lifetimes aligned with the backend's token policy.
export const ACCESS_TOKEN_COOKIE = "token";
export const REFRESH_TOKEN_COOKIE = "refreshToken";

export const ACCESS_TOKEN_MAX_AGE = 60 * 60;
export const REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 7;

// Refresh early so the access token does not expire between the proxy and render.
export const ACCESS_TOKEN_REFRESH_AHEAD_SECONDS = 60;

// Secure cookies require localhost or HTTPS, including in development.
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

export function apiBaseUrl(): string {
  if (!process.env.API_URL) throw new Error("API_URL is not configured");
  return `${process.env.API_URL}/api`;
}
