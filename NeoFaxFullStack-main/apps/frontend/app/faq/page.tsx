import type { Metadata } from "next";
import { FaqContent } from "@/components/faq/FaqContent";
import { faqEntries } from "@/lib/faq";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";
import { publicMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return publicMetadata("/faq", `${t(locale, "faqTitle")} | NeoFax`, t(locale, "seoFaqDescription"), locale);
}

export default async function FaqPage() {
  const locale = await getLocale();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: locale,
    mainEntity: faqEntries.map(({ question, answer }) => ({
      "@type": "Question",
      name: t(locale, question),
      acceptedAnswer: { "@type": "Answer", text: t(locale, answer) },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
      <FaqContent />
    </>
  );
}
