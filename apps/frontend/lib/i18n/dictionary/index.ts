import { ar } from "./ar.ts";
import { en } from "./en.ts";

export const dictionary = { en, ar } as const;

export type Locale = keyof typeof dictionary;
export type TranslationKey = keyof typeof dictionary.en;

// Arabic displays Eastern numerals (٠-٩). Separators are left alone: the Thmanyah
// fonts have no U+066C, so a Latin comma stays and only the digits swap.
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function localizeDigits(value: string | number, locale: Locale): string {
  const str = String(value);
  if (locale !== "ar") return str;
  return str.replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
}

export function t(locale: Locale, key: TranslationKey, vars?: Record<string, string | number>): string {
  let str: string = dictionary[locale][key] ?? dictionary.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      // numbers and numeric strings (pg numeric arrives as "45.00") follow the locale's
      // numeral system; other strings (emails, names, dates) are left exactly as given
      const value = typeof v === "number" || /^-?\d+(?:[.,]\d+)?$/.test(v)
        ? localizeDigits(v, locale)
        : String(v);
      str = str.replace(`{${k}}`, value);
    }
  }
  return str;
}
