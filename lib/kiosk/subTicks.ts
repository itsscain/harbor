"use client";

import { useSyncExternalStore } from "react";

// The little parts of a step ("sock on foot 1, sock on foot 2…") as a kid ticks them. They stay
// on this device (finishing the step is what syncs), for today only, and every screen shares
// them — tick two on the Today board and they're still ticked on the kid's own screen.

const KEY = "harbor-sub-ticks";
type Ticks = Record<string, number[]>;
const NONE: Ticks = {};

let day = "";
let ticks: Ticks = NONE;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { day?: string; ticks?: Ticks } | null;
    if (v?.day && v.ticks) {
      day = v.day;
      ticks = v.ticks;
    }
  } catch {
    /* private mode — they last until reload */
  }
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const tickKey = (childId: string, stepId: string) => `${childId}:${stepId}`;

/** Today's ticks (by `tickKey`), re-rendering when they change. */
export function useSubTicks(today: string): Ticks {
  return useSyncExternalStore(
    subscribe,
    () => {
      load();
      return day === today ? ticks : NONE;
    },
    () => NONE,
  );
}

export function setSubTicks(today: string, childId: string, stepId: string, next: number[]) {
  load();
  ticks = { ...(day === today ? ticks : NONE), [tickKey(childId, stepId)]: next };
  day = today;
  try {
    localStorage.setItem(KEY, JSON.stringify({ day, ticks }));
  } catch {
    /* private mode */
  }
  for (const fn of listeners) fn();
}
