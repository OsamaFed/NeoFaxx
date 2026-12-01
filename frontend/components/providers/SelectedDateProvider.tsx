"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { setSelectedDateCookie } from "@/lib/date/selectedDate";
import { isDateString } from "@/lib/utils";

type SelectedDateContextValue = {
  selectedDate: string;
  today: string;
  setSelectedDate: (date: string) => void;
  // Called by ClientDate when the browser's calendar day changes (or on first
  // load when the server guessed a different day). A selection that meant
  // "today" rolls forward with the date; an explicitly chosen past day stays.
  syncToday: (nextToday: string) => void;
};

const SelectedDateContext = createContext<SelectedDateContextValue | null>(null);

// App-wide selected day. The cookie is the persisted source of truth that the
// server reads on every render; this provider mirrors it in client state so the
// BottomNav's add sheet and the Meals page stay in sync without a reload.
export function SelectedDateProvider({
  initialDate,
  initialToday,
  children,
}: {
  initialDate: string;
  initialToday: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [selectedDate, setDate] = useState(initialDate);
  const [today, setToday] = useState(initialToday);
  // Mirrors the state so a no-op sync (very common: MealsContent and the add
  // sheet both adopt the day they render) does not rewrite the cookie.
  const selectedDateRef = useRef(initialDate);
  const todayRef = useRef(initialToday);

  const setSelectedDate = useCallback((date: string) => {
    if (!isDateString(date) || selectedDateRef.current === date) return;
    selectedDateRef.current = date;
    setDate(date);
    // Stamp the choice with the day it was made so it expires at midnight
    // instead of pulling the next launch back to a past day.
    setSelectedDateCookie(date, todayRef.current);
    // document.cookie alone does not invalidate cached RSC payloads. In the
    // installed Next version refresh clears the segment cache and BFCache,
    // including other visited cookie-dependent pages (not just this view).
    router.refresh();
  }, [router]);

  const syncToday = useCallback((nextToday: string) => {
    if (!isDateString(nextToday)) return;
    const previous = todayRef.current;
    if (previous === nextToday) return;

    todayRef.current = nextToday;
    setToday(nextToday);

    if (selectedDateRef.current === previous) {
      selectedDateRef.current = nextToday;
      setDate(nextToday);
    }
    // Keep an explicit past-day selection consistent with client state across
    // rollover; otherwise its old chosenOn stamp makes the server use today.
    setSelectedDateCookie(selectedDateRef.current, nextToday);
    // ClientDate performs the single refresh after writing both date cookies.
  }, []);

  return (
    <SelectedDateContext.Provider value={{ selectedDate, today, setSelectedDate, syncToday }}>
      {children}
    </SelectedDateContext.Provider>
  );
}

export function useSelectedDate(): SelectedDateContextValue {
  const context = useContext(SelectedDateContext);
  if (!context) {
    throw new Error("useSelectedDate must be used within SelectedDateProvider");
  }
  return context;
}
