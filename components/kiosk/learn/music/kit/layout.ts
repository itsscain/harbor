"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";

// Small shared helpers for the music screens' layout and taps.

const SHORT = "(max-height: 760px)";
const subscribeShort = (cb: () => void) => {
  const m = window.matchMedia(SHORT);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** A short wall (1280×720 and the like): music screens switch to their compact sizes so the
 *  answers and the Check button never fall off the bottom of the screen. */
export function useShortScreen() {
  return useSyncExternalStore(subscribeShort, () => window.matchMedia(SHORT).matches, () => false);
}

/** Ignore a second tap that comes too soon after the first (a little one's double tap would start
 *  the music and stop it again). Call `ok()` first thing in a handler; it says whether to act. */
export function useTapGuard(ms = 400) {
  const last = useRef(0);
  return useCallback(() => {
    const now = performance.now();
    if (now - last.current < ms) return false;
    last.current = now;
    return true;
  }, [ms]);
}
