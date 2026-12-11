"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// A kid's own visual timer. It keeps running whatever screen the wall is on (their own page,
// Home, a photo): the wall shows it small wherever it isn't open, and rings when it's over.
// Held by the wall only — it isn't worth syncing, and a reload is a fine way to cancel it.

export type KidTimer = {
  /** How long it was set for, in seconds. */
  total: number;
  /** When it ends (ms), or null while it's paused. */
  endAt: number | null;
  /** Seconds left, while it's paused. */
  left: number;
};

const timers = new Map<string, KidTimer>();
let all: ReadonlyMap<string, KidTimer> = new Map();
const listeners = new Set<() => void>();
const NONE: ReadonlyMap<string, KidTimer> = new Map();

function changed() {
  all = new Map(timers);
  for (const fn of listeners) fn();
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function startTimer(kid: string, secs: number) {
  timers.set(kid, { total: secs, endAt: Date.now() + secs * 1000, left: secs });
  changed();
}
export function stopTimer(kid: string) {
  if (timers.delete(kid)) changed();
}
export function pauseTimer(kid: string) {
  const t = timers.get(kid);
  if (!t || t.endAt == null) return;
  timers.set(kid, { ...t, endAt: null, left: Math.max(0, (t.endAt - Date.now()) / 1000) });
  changed();
}
export function resumeTimer(kid: string) {
  const t = timers.get(kid);
  if (!t || t.endAt != null) return;
  timers.set(kid, { ...t, endAt: Date.now() + t.left * 1000 });
  changed();
}
/** A little longer. */
export function addTime(kid: string, secs: number) {
  const t = timers.get(kid);
  if (!t) return;
  const left = Math.max(0, secondsLeft(t, Date.now())) + secs;
  timers.set(kid, { total: Math.max(t.total, left), endAt: t.endAt == null ? null : Date.now() + left * 1000, left });
  changed();
}

export function secondsLeft(t: KidTimer, now: number): number {
  return t.endAt == null ? t.left : Math.max(0, (t.endAt - now) / 1000);
}

/** "4:32" — rounded up, so a one-minute timer starts on 1:00 and is over at 0:00. */
export function clockLeft(secs: number): string {
  const s = Math.ceil(secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Every timer that's set, by kid. */
export function useKidTimers(): ReadonlyMap<string, KidTimer> {
  return useSyncExternalStore(subscribe, () => all, () => NONE);
}

/** The time now, refreshed `every` ms while `on`. */
export function useClock(on: boolean, every = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    const start = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, every);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, [on, every]);
  return now;
}
