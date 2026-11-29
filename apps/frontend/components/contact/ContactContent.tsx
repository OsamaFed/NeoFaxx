"use client";

import Link from "next/link";
import { ContactForm } from "@/components/contact/ContactForm";
import { SocialLinks } from "@/components/layout/SocialLinks";
import { useLocale } from "@/components/providers/LocaleProvider";

export function ContactContent() {
  const { t } = useLocale();

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 pb-20 pt-12 md:px-8 md:pt-20">
      <div className="mb-10 max-w-xl">
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{t("contactTitle")}</h1>
        <p className="font-serif-text mt-4 text-base leading-relaxed text-muted-foreground">{t("contactIntro")}</p>
      </div>
      <div className="grid gap-10 md:grid-cols-[minmax(0,1.5fr)_minmax(0,0.9fr)] md:gap-12">
        <ContactForm />
        <aside className="flex flex-col gap-8 md:pt-6">
          <div className="flex flex-col items-start gap-3">
            <h2 className="text-lg font-semibold">{t("contactEmailHeading")}</h2>
            <a
              href="mailto:osama.mohammed.work1@gmail.com"
              dir="ltr"
              className="max-w-full break-all rounded-sm text-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              osama.mohammed.work1@gmail.com
            </a>
          </div>
          <div className="flex flex-col items-start gap-3 border-t border-border/70 pt-7">
            <h2 className="text-lg font-semibold">{t("footerSocials")}</h2>
            <SocialLinks showHandle />
          </div>
          <nav aria-label={t("footerLinks")} className="flex flex-wrap gap-5 text-sm text-muted-foreground">
            <Link href="/privacy" className="rounded-sm underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("privacyTitle")}</Link>
            <Link href="/terms" className="rounded-sm underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("termsTitle")}</Link>
            <Link href="/faq" className="rounded-sm underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("faqTitle")}</Link>
          </nav>
        </aside>
      </div>
    </main>
  );
}
