import type { Metadata } from "next";
import { TermsContent } from "@/components/terms/TermsContent";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";
import { publicMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return publicMetadata("/terms", `${t(locale, "termsTitle")} | NeoFax`, t(locale, "seoTermsDescription"), locale);
}

export default function TermsPage() {
  return <TermsContent />;
}
