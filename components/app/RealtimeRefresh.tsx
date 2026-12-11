"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { subscribeHousehold } from "@/lib/kiosk/realtime";

/** Keeps the Helm live (Real-Time §5.1) — subscribes to the household's nudge topic and
 *  refreshes the current route's server data when ANY member device changes something
 *  (a child completing a step on the wall, a co-parent's edit). Debounced; cleans up its
 *  channel on unmount. The parent's OWN edits are already instant via Server-Action
 *  revalidation — this covers changes made elsewhere. */
export function RealtimeRefresh({ householdId }: { householdId: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!householdId) return;
    let t: number | undefined;
    let last = Date.now();
    const refresh = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        last = Date.now();
        router.refresh();
      }, 400);
    };
    const unsub = subscribeHousehold(householdId, refresh);
    // A phone that was asleep (or offline) missed whatever happened meanwhile: catch up the
    // moment the app is looked at again, so it's never showing an hour-old day.
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 4000) refresh();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    window.addEventListener("online", back);
    window.addEventListener("pageshow", back);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
      window.removeEventListener("online", back);
      window.removeEventListener("pageshow", back);
      unsub();
    };
  }, [householdId, router]);
  return null;
}
