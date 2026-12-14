"use client";

import { useSyncExternalStore } from "react";
import { afterAnswer, afterAsk, afterTold, howItWent, MOVE_REST_MS, newClock, type FocusClock, type FocusResult } from "./focus";

// The clocks that are running for kids with ADHD support (lib/kiosk/focus.ts has the rules).
// One per kid: the step they're on. Held by this wall only, like a kid's own timer — a reload
// simply starts the step's time again, which is the kind thing to do anyway.

const clocks = new Map<string, FocusClock>();
let all: ReadonlyMap<string, FocusClock> = new Map();
const NO_CLOCKS: ReadonlyMap<string, FocusClock> = new Map();
const listeners = new Set<() => void>();

function changed() {
  all = new Map(clocks);
  for (const fn of listeners) fn();
}
function subscribe(fn: () => void) {
  loadStarted();
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Make sure this step is being timed for this kid. The same step again changes nothing; a
 *  different step replaces what was there. */
export function ensureClock(spec: { key: string; childId: string; stepId: string; routineId: string; allowMin: number }, now: number) {
  if (clocks.get(spec.childId)?.key === spec.key) return;
  clocks.set(spec.childId, newClock(spec, now));
  changed();
}
export function dropClock(childId: string) {
  if (clocks.delete(childId)) changed();
}
export function focusClocks(): ReadonlyMap<string, FocusClock> {
  return all;
}

// When each kid last ticked something: their next clock waits a few seconds for the tick to be
// saved (it can still be undone), so nothing starts timing a step that's already done.
const finishedAt = new Map<string, number>();
export function lastFinishedAt(childId: string): number {
  return finishedAt.get(childId) ?? 0;
}
/** The step got done. Says how it went (inside its time, or after the bell), for the praise. */
export function finishClock(childId: string, stepId: string, now: number): FocusResult | null {
  finishedAt.set(childId, now);
  const c = clocks.get(childId);
  if (!c || c.stepId !== stepId) return null;
  clocks.delete(childId);
  changed();
  return howItWent(c, now);
}
/** The bell rang for this kid's step. */
export function ringClock(childId: string, now: number) {
  const c = clocks.get(childId);
  if (!c) return;
  clocks.set(childId, afterAsk(c, now));
  changed();
}
/** They answered the bell ("Still going", or a touch on their step). True when one was waiting. */
export function answerClock(childId: string, now: number): boolean {
  const c = clocks.get(childId);
  if (!c?.waiting) return false;
  clocks.set(childId, afterAnswer(c, now));
  changed();
  return true;
}
export function toldClock(childId: string) {
  const c = clocks.get(childId);
  if (!c || c.told) return;
  clocks.set(childId, afterTold(c));
  changed();
}
/** Nothing rings for this long (they're on a move break). */
export function holdClock(childId: string, ms: number, now: number) {
  const c = clocks.get(childId);
  if (!c) return;
  clocks.set(childId, { ...c, waiting: false, dueAt: Math.max(c.dueAt, now) + ms });
  changed();
}

/** Every clock that's running, by kid. */
export function useFocusClocks(): ReadonlyMap<string, FocusClock> {
  return useSyncExternalStore(
    subscribe,
    () => all,
    () => NO_CLOCKS,
  );
}

// ── "Let's go" ───────────────────────────────────────────────────────────────
// A routine a kid has started today. Nothing is timed (and nothing rings) for a routine they
// haven't begun: the clock is for a kid who's here, not for an empty kitchen at 6:30.

const STARTED_KEY = "harbor.focusStarted.v1";
const started = new Set<string>();
let startedAll: ReadonlySet<string> = new Set();
const NOT_STARTED: ReadonlySet<string> = new Set();
let startedLoaded = false;

export const startKey = (day: string, childId: string, routineId: string) => `${day}:${childId}:${routineId}`;

function loadStarted() {
  if (startedLoaded || typeof window === "undefined") return;
  startedLoaded = true;
  try {
    const v = JSON.parse(window.sessionStorage.getItem(STARTED_KEY) ?? "[]") as unknown;
    if (Array.isArray(v)) for (const k of v) if (typeof k === "string") started.add(k);
    startedAll = new Set(started);
  } catch {
    /* nothing kept */
  }
}
export function markStarted(day: string, childId: string, routineId: string) {
  loadStarted();
  const key = startKey(day, childId, routineId);
  if (started.has(key)) return;
  // (Yesterday's are no use to anyone.)
  for (const k of [...started]) if (!k.startsWith(`${day}:`)) started.delete(k);
  started.add(key);
  startedAll = new Set(started);
  try {
    window.sessionStorage.setItem(STARTED_KEY, JSON.stringify([...started]));
  } catch {
    /* it still holds for this page */
  }
  for (const fn of listeners) fn();
}
export function isStarted(day: string, childId: string, routineId: string): boolean {
  loadStarted();
  return started.has(startKey(day, childId, routineId));
}
/** The routines kids have started today (keys from `startKey`). */
export function useStarted(): ReadonlySet<string> {
  return useSyncExternalStore(
    subscribe,
    () => startedAll,
    () => NOT_STARTED,
  );
}

// ── Telling a grown-up ───────────────────────────────────────────────────────
const told = new Set<string>();
/** True the first time today for this kid's routine: a grown-up hears once, not every step. */
export function claimTell(day: string, childId: string, routineId: string): boolean {
  const key = startKey(day, childId, routineId);
  if (told.has(key)) return false;
  told.add(key);
  return true;
}

// ── Move breaks ──────────────────────────────────────────────────────────────
const moved = new Map<string, { at: number; id: string; n: number }>();
/** Their last move break: which one, when, and how many so far (so the next one is different). */
export function lastMove(childId: string): { at: number; id: string | null; n: number } {
  return moved.get(childId) ?? { at: 0, id: null, n: 0 };
}
export function noteMove(childId: string, id: string, now: number) {
  moved.set(childId, { at: now, id, n: (moved.get(childId)?.n ?? 0) + 1 });
  for (const fn of listeners) fn();
}
/** Milliseconds until they can take another (0 = now). */
export function moveRestLeft(childId: string, now: number): number {
  const m = moved.get(childId);
  return m ? Math.max(0, m.at + MOVE_REST_MS - now) : 0;
}
