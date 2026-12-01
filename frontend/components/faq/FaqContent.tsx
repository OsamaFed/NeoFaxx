"use client";

import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import { faqEntries } from "@/lib/faq";

export function FaqContent() {
  const { t } = useLocale();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 pb-20 pt-12 md:px-8 md:pt-20">
      <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{t("faqTitle")}</h1>
      <p className="font-serif-text mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground">{t("faqIntro")}</p>
      <div className="mt-12">
        {faqEntries.map(({ question, answer }) => (
          <section key={question} className="border-t border-border/70 py-7">
            <h2 className="text-xl font-semibold">{t(question)}</h2>
            <p className="font-serif-text mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">{t(answer)}</p>
          </section>
        ))}
      </div>
      <nav aria-label={t("footerLinks")} className="mt-6 flex flex-wrap gap-5 text-sm">
        <Link href="/terms" className="rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("termsTitle")}</Link>
        <Link href="/privacy" className="rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("privacyTitle")}</Link>
        <Link href="/contact" className="rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("footerContact")}</Link>
      </nav>
    </main>
  );
}
