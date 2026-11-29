"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { setClientDateCookie } from "@/lib/date/clientDate";
import { useSelectedDate } from "@/components/providers/SelectedDateProvider";
import { getLocalDateString } from "@/lib/utils";

// Keeps the server's notion of "today" aligned with the user's calendar.
//
// The cookie is written on mount and re-checked whenever the tab regains focus
// or becomes visible again. If the local day is different from the one the
// server just rendered with (a timezone gap on first load, or the app sitting
// open across midnight), the provider rolls a "today" selection forward and we
// refresh the server components so their data and date belong to the new day.
export function ClientDate({ serverToday }: { serverToday: string }) {
  const router = useRouter();
  const { syncToday } = useSelectedDate();
  const renderedToday = useRef(serverToday);
  const refreshRequestedFor = useRef<string | null>(null);

  useEffect(() => {
    renderedToday.current = serverToday;
    refreshRequestedFor.current = null;
  }, [serverToday]);

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout>;
    function sync() {
      const localToday = getLocalDateString();
      setClientDateCookie(localToday);
      syncToday(localToday);

      if (localToday !== renderedToday.current && refreshRequestedFor.current !== localToday) {
        refreshRequestedFor.current = localToday;
        router.refresh();
      }

      // Also roll over while the app stays visible. Construct local midnight
      // rather than adding 24 hours: DST days are not always 24 hours long.
      clearTimeout(midnightTimer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      midnightTimer = setTimeout(sync, midnight.getTime() - now.getTime() + 50);
    }

    sync();
    window.addEventListener("focus", sync);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearTimeout(midnightTimer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router, syncToday]);

  return null;
}
