import type { TranslationKey } from "./i18n/dictionary/index.ts";

// Shared by the rendered page and its FAQPage structured data so both always say the same thing.
export const faqEntries: { question: TranslationKey; answer: TranslationKey }[] = [
  { question: "faqQuestion1", answer: "faqAnswer1" },
  { question: "faqQuestion2", answer: "faqAnswer2" },
  { question: "faqQuestion3", answer: "faqAnswer3" },
  { question: "faqQuestion4", answer: "faqAnswer4" },
  { question: "faqQuestion5", answer: "faqAnswer5" },
];
