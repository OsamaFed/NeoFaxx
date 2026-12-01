"use client";

import { ErrorScreen } from "@/components/layout/error-screen";
import { useLocale } from "@/components/providers/LocaleProvider";

export default function AppErrorBoundary({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { t } = useLocale();
  return <ErrorScreen title={t("errorTitle")} body={t("errorBody")} button={t("retryButton")} retry={retry} />;
}