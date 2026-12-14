"use client";

import { useEffect, useRef } from "react";
import { BUILD_ID } from "./deviceState";
import { shouldUpdate } from "./updateRule";

// A wall is a page that never closes, so nothing ever loads a new release into it: its service
// worker is registered under the build it started with, and re-checking that same file finds
// nothing new. So the wall asks the site which build is live, and when that isn't the one it's
// running it reloads into it — but only while nobody is using it, and it comes back resting, so
// nobody sees it happen. Offline, a reload still falls back to the saved shell (the service
// worker stays in place: this is a plain reload, not the "Update now" clean-out).

const ASK_EVERY = 10 * 60_000;
const TRIED = "harbor-update-tried";
const RESUME = "harbor-resume-rest";

function readTried(): { build: string; at: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(TRIED) ?? "null") as { build?: unknown; at?: unknown } | null;
    return v && typeof v.build === "string" && typeof v.at === "number" ? { build: v.build, at: v.at } : null;
  } catch {
    return null;
  }
}

/** After an update that happened while the wall was resting: come straight back to rest. */
export function resumeRestOnce(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const at = Number(sessionStorage.getItem(RESUME) ?? 0);
    sessionStorage.removeItem(RESUME);
    return at > 0 && Date.now() - at < 120_000;
  } catch {
    return false;
  }
}

/** Keep this screen on the live build. `resting` / `busy` come from the screen that knows;
 *  `hours` limits it to part of the day (a bedside screen never reloads while a kid sleeps). */
export function useAutoUpdate({ resting, busy, hours }: { resting: boolean; busy: boolean; hours?: [from: number, to: number] }) {
  const now = useRef({ resting, busy, hours });
  useEffect(() => {
    now.current = { resting, busy, hours };
  });
  useEffect(() => {
    if (BUILD_ID === "dev") return;
    let live: string | null = null;
    let touched = Date.now();
    const touch = () => (touched = Date.now());
    const ask = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (res.ok) live = ((await res.json()) as { build?: string }).build ?? null;
      } catch {
        /* offline or mid-deploy: ask again later */
      }
    };
    const consider = () => {
      const t = Date.now();
      const span = now.current.hours;
      if (span) {
        const h = new Date(t).getHours();
        if (h < span[0] || h >= span[1]) return;
      }
      if (!shouldUpdate({ live, mine: BUILD_ID, resting: now.current.resting, busy: now.current.busy, idle: t - touched, tried: readTried(), now: t })) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        localStorage.setItem(TRIED, JSON.stringify({ build: live, at: t }));
        if (now.current.resting) sessionStorage.setItem(RESUME, String(t));
      } catch {
        /* still worth the reload */
      }
      window.location.reload();
    };
    const first = window.setTimeout(ask, 45_000);
    const asking = window.setInterval(ask, ASK_EVERY);
    const considering = window.setInterval(consider, 20_000);
    const onVisible = () => document.visibilityState === "visible" && void ask();
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    window.addEventListener("online", ask);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(asking);
      window.clearInterval(considering);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("online", ask);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
