import type { Metadata } from "next";
import { PrivacyContent } from "@/components/privacy/PrivacyContent";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";
import { publicMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return publicMetadata("/privacy", `${t(locale, "privacyTitle")} | NeoFax`, t(locale, "privacyIntro"), locale);
}

export default function PrivacyPage() {
  return <PrivacyContent />;
}
