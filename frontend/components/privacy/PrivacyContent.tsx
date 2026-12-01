"use client";

import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import type { TranslationKey } from "@/lib/i18n/dictionary";

const sections: { title: TranslationKey; body: TranslationKey }[] = [
  { title: "privacyAccountTitle", body: "privacyAccountBody" },
  { title: "privacyPurposeTitle", body: "privacyPurposeBody" },
  { title: "privacyProvidersTitle", body: "privacyProvidersBody" },
  { title: "privacyAnalyticsTitle", body: "privacyAnalyticsBody" },
  { title: "privacyStorageTitle", body: "privacyStorageBody" },
  { title: "privacyDeleteTitle", body: "privacyDeleteBody" },
  { title: "privacyUpdatesTitle", body: "privacyUpdatesBody" },
];

export function PrivacyContent() {
  const { t } = useLocale();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pb-20 pt-12 md:px-8 md:pt-20">
      <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{t("privacyTitle")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{t("privacyUpdated")}</p>
      <p className="font-serif-text mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground">{t("privacyIntro")}</p>
      <div className="mt-12">
        {sections.map(({ title, body }) => (
          <section key={title} className="border-t border-border/70 py-7">
            <h2 className="text-xl font-semibold">{t(title)}</h2>
            <p className="font-serif-text mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">{t(body)}</p>
          </section>
        ))}
      </div>
      <nav aria-label={t("footerLinks")} className="mt-6 flex flex-wrap gap-5 text-sm">
        <Link href="/terms" className="rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("termsTitle")}</Link>
        <Link href="/faq" className="rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("faqTitle")}</Link>
        <Link href="/contact" className="rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("footerContact")}</Link>
      </nav>
    </main>
  );
}
