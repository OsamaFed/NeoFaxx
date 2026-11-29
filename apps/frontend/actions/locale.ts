"use server";

import { cookies } from "next/headers";
import type { Locale } from "@/lib/i18n/dictionary";

export async function setLocale(locale: Locale) {
  const cookieStore = await cookies();
  cookieStore.set("locale", locale, { maxAge: 60 * 60 * 24 * 365, path: "/" });
}
