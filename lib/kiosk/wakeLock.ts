"use client";

import { useEffect } from "react";

/**
 * Keep the screen on while the wall is up. A wall tablet that locks itself is a dark wall —
 * and no web page can wake a locked iPad, so a routine that starts at 6:30 would never show.
 * Asks for the Screen Wake Lock on load and again whenever the system drops it (the page was
 * hidden, the battery ran low), on any tap, and once a minute. Harmless where it isn't
 * supported. (Set the tablet's own Auto-Lock to Never too — this is the belt to that suspenders.)
 */
export function useWakeLock(on = true) {
  useEffect(() => {
    if (!on || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let asking = false;
    let stopped = false;
    const ask = async () => {
      if (stopped || asking || (lock && !lock.released) || document.visibilityState !== "visible") return;
      asking = true;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (stopped) void got.release().catch(() => {});
        else lock = got;
      } catch {
        /* low battery, or not allowed yet — the next tap or minute asks again */
      } finally {
        asking = false;
      }
    };
    const onAsk = () => void ask();
    void ask();
    document.addEventListener("visibilitychange", onAsk);
    window.addEventListener("pointerdown", onAsk, { passive: true });
    const id = window.setInterval(onAsk, 60_000);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onAsk);
      window.removeEventListener("pointerdown", onAsk);
      window.clearInterval(id);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}
