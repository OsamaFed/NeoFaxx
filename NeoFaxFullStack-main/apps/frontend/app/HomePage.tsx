import Link from "next/link";
import { BarChart3, Circle, ClipboardList, Lock, ScanLine, Zap } from "lucide-react";
import { getLocale } from "@/lib/i18n/locale";
import { localizeDigits, t as translate, type Locale, type TranslationKey } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/layout/Logo";
import { SocialLinks } from "@/components/layout/SocialLinks";

const container = "mx-auto w-full max-w-md px-6 md:max-w-2xl md:px-8 lg:max-w-4xl";
const glassCard =
  "rounded-2xl border border-border/70 bg-card/60 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]";

const ctaClass = "inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export default async function HomePage() {
  const locale = await getLocale();
  const t = (key: TranslationKey) => translate(locale, key);

  const features = [
    { icon: Zap, title: t("specialFastTitle"), desc: t("specialFastDesc") },
    { icon: ScanLine, title: t("specialFreeTitle"), desc: t("specialFreeDesc") },
    { icon: BarChart3, title: t("featGoalsTitle"), desc: t("featGoalsDesc") },
  ];

  const pains = [
    { icon: ClipboardList, title: t("painSetupTitle"), desc: t("painSetupDesc") },
    { icon: Lock, title: t("painPaywallTitle"), desc: t("painPaywallDesc") },
  ];

  const steps = [
    { title: t("step1Title"), desc: t("step1Desc") },
    { title: t("step2Title"), desc: t("step2Desc") },
    { title: t("step3Title"), desc: t("step3Desc") },
  ];

  return (
    <main className="relative flex-1 overflow-x-clip bg-background text-foreground">
      <section className={container}>
        <div className="flex flex-col items-center gap-7 pb-16 pt-8 text-center lg:grid lg:grid-cols-2 lg:items-center lg:gap-12 lg:pb-24 lg:pt-16 lg:text-start">
          <div className="flex flex-col items-center gap-5 lg:items-start lg:gap-6">
            <span className="inline-flex h-8 items-center gap-2 rounded-full border border-primary/30 bg-primary px-3 text-xs font-medium text-primary-foreground">
              <Circle aria-hidden="true" className="size-3.5" />
              {t("heroBadge")}
            </span>
            {/* Keep the LCP copy visible in the server HTML, before hydration. */}
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl md:text-5xl lg:text-6xl">
              {t("heroTitle")}
            </h1>
            <p className="font-serif-text max-w-md text-base text-muted-foreground md:text-lg lg:text-xl">
              {t("heroSubtitle")}
            </p>
            <div className="flex w-full flex-col gap-3 sm:flex-row lg:max-w-sm lg:flex-col">
              <Link
                href="/onboarding/experience"
                className={cn(ctaClass, "w-full bg-primary text-primary-foreground hover:bg-primary/90 sm:flex-1 lg:flex-none", locale === "ar" && "font-elongate-ar")}
              >
                {t("getStarted")}
              </Link>
              <Link
                href="/login"
                className={cn(ctaClass, "w-full border border-border bg-transparent hover:bg-primary/5 sm:flex-1 lg:flex-none")}
              >
                {t("login")}
              </Link>
            </div>
          </div>
          <TodayPreview locale={locale} />
        </div>
      </section>

      <section className={container}>
        <div className="flex flex-col pb-16 lg:pb-24">
          <div className="mb-10 flex flex-col items-center gap-3 text-center">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{t("featuresTitle")}</h2>
            <p className="font-serif-text max-w-md text-muted-foreground md:text-lg">{t("featuresIntro")}</p>
          </div>

          <div className="mb-14 grid grid-cols-1 gap-5 sm:grid-cols-2 md:gap-6">
            {pains.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className={`${glassCard} flex items-start gap-5 p-6 md:p-8`}
              >
                <div className="rounded-xl bg-muted/70 p-3">
                  <Icon className="size-5 text-muted-foreground" />
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="font-serif-text text-sm leading-relaxed text-muted-foreground">{desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-6">
            {features.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className={`${glassCard} flex items-start gap-5 p-6 md:flex-col md:items-start md:p-8`}
              >
                <div className="rounded-xl bg-primary/10 p-3">
                  <Icon className="size-5 text-primary" />
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="font-serif-text text-sm leading-relaxed text-muted-foreground">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={container}>
        <div className="flex flex-col pb-16 lg:pb-24">
          <div className="mb-10 flex flex-col items-center gap-3 text-center">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{t("stepTitle")}</h2>
            <p className="font-serif-text max-w-md text-muted-foreground md:text-lg">{t("stepsIntro")}</p>
          </div>
          <ol className="flex flex-col gap-5 md:grid md:grid-cols-3 md:gap-6">
            {steps.map(({ title, desc }, index) => (
              <li
                key={title}
                className={`${glassCard} flex items-start gap-5 p-6 md:flex-col md:p-8`}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-base font-semibold text-primary">
                  {localizeDigits(index + 1, locale)}
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="font-serif-text text-sm leading-relaxed text-muted-foreground">{desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={container}>
        <div className="flex flex-col pb-16 lg:pb-24">
          <div className={`${glassCard} flex flex-col items-center gap-6 px-6 py-12 text-center md:p-12`}>
            <div className="flex flex-col gap-3">
              <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{t("ctaTitle")}</h2>
              <p className="font-serif-text max-w-md text-muted-foreground md:text-lg">{t("ctaDesc")}</p>
            </div>
            <Link
              href="/onboarding/experience"
              className={cn(ctaClass, "w-full bg-primary text-primary-foreground hover:bg-primary/90 sm:w-auto sm:px-10", locale === "ar" && "font-elongate-ar")}
            >
              {t("getStarted")}
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/70 bg-muted/20">
        <div className={container}>
          <div className="grid gap-10 py-12 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-8 md:py-16">
            <div className="flex max-w-sm flex-col items-start gap-3">
              <Logo size="sm" />
              <p className="font-serif-text text-sm leading-relaxed text-muted-foreground">
                {t("footerDescription")}
              </p>
            </div>
            <nav aria-label={t("footerLinks")} className="flex flex-col items-start gap-3 text-sm">
              <h2 className="font-semibold">{t("footerLinks")}</h2>
              <Link href="/contact" className="rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t("footerContact")}
              </Link>
              <Link href="/privacy" className="rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t("privacyTitle")}
              </Link>
              <Link href="/terms" className="rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t("termsTitle")}
              </Link>
              <Link href="/faq" className="rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t("faqTitle")}
              </Link>
            </nav>
            <div className="flex flex-col items-start gap-3">
              <h2 className="text-sm font-semibold">{t("footerSocials")}</h2>
              <SocialLinks />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/70 py-6 text-xs text-muted-foreground">
            <span>{t("appName")} © {localizeDigits(new Date().getFullYear(), locale)}</span>
            <Link
              href="/login"
              className="rounded-sm hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t("login")}
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}

function TodayPreview({ locale }: { locale: Locale }) {
  const t = (key: TranslationKey) => translate(locale, key);

  const rows = [
    { label: t("protein"), value: 75, goal: 120, unit: t("gramUnit") },
    { label: t("carbs"), value: 120, goal: 250, unit: t("gramUnit") },
    { label: t("fat"), value: 40, goal: 70, unit: t("gramUnit") },
  ];

  return (
    <div className={`${glassCard} w-full p-5 sm:p-6 lg:p-8`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{t("today")}</span>
        <span className="text-sm font-semibold tabular-nums">
          <span dir="ltr" className="inline-block">
            {localizeDigits(850, locale)}
          </span>
          <span className="text-xs font-normal tabular-nums text-muted-foreground"> / {localizeDigits(2000, locale)} {t("kcalUnit")}</span>
        </span>
      </div>
      <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          style={{ width: "42.5%" }}
          className="h-full rounded-full bg-primary"
        />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
        {rows.map(({ label, value, goal, unit }) => (
          <div key={label} className="flex flex-col gap-1 rounded-xl bg-muted/60 p-3 sm:p-4">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="text-xs font-semibold tabular-nums text-foreground sm:text-sm">
              {localizeDigits(value, locale)}
              <span className="text-xs font-normal tabular-nums text-muted-foreground">/ {localizeDigits(goal, locale)}{unit}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
