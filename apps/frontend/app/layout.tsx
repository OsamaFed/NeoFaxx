import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/inter";
import "@fontsource-variable/literata";
import "./globals.css";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";
import { AppShell } from "@/components/providers/AppShell";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/server/sessionConstants";
import { SEO_KEYWORDS, SITE_NAME, absoluteUrl, shareImagePath, siteUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const description = t(locale, "metaDescription");
  const shareImage = shareImagePath(locale);
  const shareImageAlt = t(locale, "shareImageAlt");

  return {
    metadataBase: siteUrl,
    title: {
      default: "NeoFax",
      template: `%s | ${SITE_NAME}`,
    },
    // Keep the Search Console verification tag exactly as it is.
    verification: {
      google: "kNPzw5Su2MouW9xuNxihudNFbaP0DY97PYnI4IVobyY",
    },
    description,
    keywords: SEO_KEYWORDS,
    applicationName: SITE_NAME,
    alternates: { canonical: absoluteUrl("/") },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: "NeoFax",
      description,
      url: absoluteUrl("/"),
      locale: locale === "ar" ? "ar" : "en_US",
      images: [
        { url: shareImage, width: 1200, height: 630, type: "image/jpeg", alt: shareImageAlt },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "NeoFax",
      description,
      images: [{ url: shareImage, alt: shareImageAlt }],
    },
    // Public pages override this with index:true; private app screens stay out.
    robots: { index: false, follow: false },
    manifest: "/manifest.json",
    icons: {
      icon: [
        {
          url: "/icon-light-32x32.png",
          media: "(prefers-color-scheme: light)",
          sizes: "32x32",
          type: "image/png",
        },
        {
          url: "/icon-dark-32x32.png",
          media: "(prefers-color-scheme: dark)",
          sizes: "32x32",
          type: "image/png",
        },
      ],
      apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}

// Without viewport-fit=cover iOS keeps the layout viewport above the home
// indicator, so every env(safe-area-inset-*) resolves to 0.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var theme = localStorage.getItem('theme');
    if (theme === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  // The proxy owns session validation/refresh; the root layout only needs to
  // know whether a session exists so the logo can point at the right home.
  // Reading the cookie keeps the landing/auth pages from calling the API on
  // every render just to decide a link target.
  const cookieStore = await cookies();
  const isLoggedIn = Boolean(
    cookieStore.get(ACCESS_TOKEN_COOKIE)?.value || cookieStore.get(REFRESH_TOKEN_COOKIE)?.value,
  );

  const webSiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${absoluteUrl("/")}#website`,
    url: absoluteUrl("/"),
    name: SITE_NAME,
    description: t(locale, "metaDescription"),
    inLanguage: locale === "ar" ? "ar" : "en",
    publisher: { "@type": "Organization", name: SITE_NAME },
  };

  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(webSiteJsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <AppShell locale={locale} isLoggedIn={isLoggedIn}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
