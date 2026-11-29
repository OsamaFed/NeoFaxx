import type { Metadata } from "next";
import { ContactContent } from "@/components/contact/ContactContent";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";
import { publicMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return publicMetadata("/contact", `${t(locale, "contactTitle")} | NeoFax`, t(locale, "seoContactDescription"), locale);
}

export default function ContactPage() {
  return <ContactContent />;
}
