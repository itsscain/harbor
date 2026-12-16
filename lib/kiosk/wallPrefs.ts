"use client";

import { useSyncExternalStore } from "react";

// How THIS wall moves and sounds — a grown-up's choice in the wall's Parent menu, kept on this
// device. `motion`: full (everything), gentle (nothing moves by itself — only what's touched),
// still (nothing animates). `bells`: the soft bells when a routine's time starts or is nearly up.
// `boats`: the kids' own boats on Today (at their spots, and on the lane while a routine is open).

export type WallMotion = "full" | "gentle" | "still";
export type WallPrefs = { motion: WallMotion; bells: boolean; boats: boolean };

const KEY = "harbor-wall-prefs";
const DEFAULT: WallPrefs = { motion: "full", bells: true, boats: true };
let prefs: WallPrefs = DEFAULT;
let loaded = false;
const listeners = new Set<() => void>();

function apply() {
  const root = document.documentElement;
  if (prefs.motion === "full") delete root.dataset.motion;
  else root.dataset.motion = prefs.motion;
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<WallPrefs> | null;
    if (v) prefs = { motion: v.motion === "gentle" || v.motion === "still" ? v.motion : "full", bells: v.bells !== false, boats: v.boats !== false };
  } catch {
    /* private mode — the defaults */
  }
  apply();
}

function subscribe(fn: () => void) {
  load();
  listeners.add(fn);
  fn();
  return () => {
    listeners.delete(fn);
  };
}

export function useWallPrefs(): WallPrefs {
  return useSyncExternalStore(
    subscribe,
    () => prefs,
    () => DEFAULT,
  );
}

export function setWallPrefs(next: Partial<WallPrefs>) {
  load();
  prefs = { ...prefs, ...next };
  apply();
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* private mode — lasts until reload */
  }
  for (const fn of listeners) fn();
}
