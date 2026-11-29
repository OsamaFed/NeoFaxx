import HomePage from "./HomePage";
import { publicMetadata } from "@/lib/seo";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";

export async function generateMetadata() {
  const locale = await getLocale();
  return publicMetadata("/", t(locale, "seoHomeTitle"), t(locale, "metaDescription"), locale);
}

export default HomePage;
