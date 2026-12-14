"use client";

import { useSyncExternalStore } from "react";

// What a PIN is being asked FOR. A kid who runs to find a grown-up says "I need the PIN" and has
// forgotten why by the time they get there, so the pad itself says it: who is asking, for what,
// what it costs and what the PIN will do. And when nobody came before the wall went back to
// Today, the ask isn't lost: it waits on the wall for half an hour (components/kiosk/wall/
// WaitingAsks.tsx), and a tap brings the same pad back.

/** How to bring an ask back: the screen it lives on opens with its pad already up. */
export type PinResume =
  | { k: "reward"; childId: string; itemId: string }
  | { k: "timeoff"; childId: string }
  | { k: "step"; childId: string; stepId: string }
  | { k: "chore"; childId: string; choreId: string }
  /** Somebody's chore on the Chores tab (a grown-up's, or "who did it?"): the tab opens. */
  | { k: "chores" };

export type PinAsk = {
  /** Whose ask it is (a kid or a grown-up in the family), or nothing for the wall's own doors. */
  whoId?: string | null;
  /** "Milo is asking for" · "Milo says this is done" · "For a grown-up". */
  lead: string;
  /** The thing itself: "Movie night". */
  what: string;
  /** The family's picture for it (a picture key), when it has one. */
  pic?: string | null;
  /** Harbor's own mark, when it has no picture. */
  icon?: "settings" | "medicine" | "timeoff" | "reward" | "check";
  /** Short facts, each a few words: "50 stars", "285 left after". */
  facts?: string[];
  /** What the PIN does here: "Your PIN spends the stars." */
  does: string;
  /** Kept waiting on the wall when the pad goes away unanswered. */
  resume?: PinResume;
};

export type WaitingAsk = { key: string; at: number; ask: PinAsk };

/** An unanswered ask waits this long, then it's forgotten. */
export const ASK_WAITS_MS = 30 * 60_000;
/** While a pad with someone's ask is up, the wall waits at least this long before it rests. */
export const ASK_HOLDS_MS = 5 * 60_000;
const KEY = "harbor.pinAsks.v1";

const keyOf = (r: PinResume) => (r.k === "chores" ? "chores" : `${r.k}:${r.childId}:${"itemId" in r ? r.itemId : "stepId" in r ? r.stepId : "choreId" in r ? r.choreId : ""}`);

const openKeys = new Map<string, number>();
let asksOpen = 0;
let waiting: WaitingAsk[] = [];
let loaded = false;
const NONE: WaitingAsk[] = [];
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const v = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]") as WaitingAsk[];
    if (Array.isArray(v)) waiting = v.filter((w) => w && typeof w.key === "string" && typeof w.at === "number" && w.ask && typeof w.ask.what === "string");
  } catch {
    /* nothing kept */
  }
}
function set(next: WaitingAsk[]) {
  waiting = next;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* it still holds for this page */
  }
  for (const fn of listeners) fn();
}
function subscribe(fn: () => void) {
  load();
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** A pad is on screen. Call the returned function when it leaves: "ok" (the PIN was right),
 *  "cancel" (someone closed it), or nothing at all when it was swept away unanswered. */
export function padOpened(ask: PinAsk | null | undefined): (how?: "ok" | "cancel") => void {
  load();
  const key = ask?.resume ? keyOf(ask.resume) : null;
  if (key) {
    asksOpen += 1;
    openKeys.set(key, (openKeys.get(key) ?? 0) + 1);
    // It's being answered right now, so it isn't waiting any more.
    if (waiting.some((w) => w.key === key)) set(waiting.filter((w) => w.key !== key));
  }
  let left = false;
  const openedAt = Date.now();
  return (how) => {
    if (left) return;
    left = true;
    if (!key || !ask) return;
    asksOpen = Math.max(0, asksOpen - 1);
    openKeys.set(key, Math.max(0, (openKeys.get(key) ?? 1) - 1));
    if (how) return;
    // Swept away with nobody answering (the wall went back to Today). A moment later, unless the
    // same pad is simply back (a re-render), it waits on the wall.
    window.setTimeout(() => {
      if ((openKeys.get(key) ?? 0) > 0) return;
      set([...waiting.filter((w) => w.key !== key), { key, at: openedAt, ask }]);
    }, 80);
  };
}

/** Is someone's ask up on a PIN pad right now? (The wall holds off resting while one is: the
 *  kid has gone to find a grown-up.) */
export function askPadOpen(): boolean {
  return asksOpen > 0;
}

export function dropWaiting(key: string) {
  load();
  if (waiting.some((w) => w.key === key)) set(waiting.filter((w) => w.key !== key));
}

/** Forget what's waited too long, or is about someone who isn't here any more. */
export function pruneWaiting(now: number, known: (id: string) => boolean) {
  load();
  const keep = waiting.filter((w) => now - w.at < ASK_WAITS_MS && (!w.ask.whoId || known(w.ask.whoId)));
  if (keep.length !== waiting.length) set(keep);
}

/** Asks still waiting for a grown-up, oldest first. */
export function useWaitingAsks(): WaitingAsk[] {
  return useSyncExternalStore(
    subscribe,
    () => waiting,
    () => NONE,
  );
}

/** "just now" · "4 minutes ago" · "half an hour ago". */
export function askedAgo(at: number, now: number): string {
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 1) return "just now";
  if (min === 1) return "a minute ago";
  if (min >= 28) return "half an hour ago";
  return `${min} minutes ago`;
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** The facts for spending stars: what it costs and what's left after. */
export function starFacts(cost: number, have: number): string[] {
  return [plural(cost, "star"), `${Math.max(0, have - cost)} left after`];
}
/** The fact for something that earns stars (nothing when it earns none). */
export function earnFact(points: number): string[] {
  return points > 0 ? [`Earns ${plural(points, "star")}`] : [];
}

/** The wall's own Settings door (the lock in the rail). Nothing a kid needs. */
export const SETTINGS_ASK: PinAsk = {
  lead: "For a grown-up",
  what: "This screen's Settings",
  icon: "settings",
  does: "Sound, sleep, how it looks, and updates.",
};
