import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSelectedDate, getTodayDateString, readSession } from "@/lib/server/session";
import { getLocalDateString } from "@/lib/utils";
import { BottomNav } from "@/components/layout/BottomNav";
import { Tour } from "@/components/tour/Tour";
import { PageTransition } from "@/components/layout/PageTransition";
import { ClientDate } from "@/components/providers/ClientDate";
import { SelectedDateProvider } from "@/components/providers/SelectedDateProvider";
import { getProfile } from "@/actions/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [session, today] = await Promise.all([
    readSession(),
    getTodayDateString(getLocalDateString),
  ]);
  const storedSelectedDate = await getSelectedDate(today);

  // An API outage is not a sign-out; let the error boundary offer retry.
  if (session.status === "unreachable") {
    throw new Error("API unreachable");
  }
  if (session.status === "unauthenticated" || session.status === "refreshable") {
    // Rendering cannot write cookies; the route handler recovers or clears the session.
    redirect("/session-expired");
  }

  // Match the pages' cookie and future-day clamp so client and server agree.
  const selectedDate =
    storedSelectedDate && storedSelectedDate <= today ? storedSelectedDate : today;
  // readSession exposes status only, not identity. Use the authenticated API
  // profile rather than trusting a decoded cookie or sharing anonymous state.
  const profile = await getProfile();
  const userId = profile?.id != null ? String(profile.id) : null;

  // Every page except /account must call requireGoals(); this layout only checks auth.
  return (
    <SelectedDateProvider initialDate={selectedDate} initialToday={today}>
      <PageTransition>{children}</PageTransition>
      <BottomNav />
      <Tour key={userId ?? "unknown"} userId={userId} />
      <ClientDate serverToday={today} />
    </SelectedDateProvider>
  );
}
