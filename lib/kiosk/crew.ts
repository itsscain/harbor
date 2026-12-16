// TODAY'S BOARD — what each kid's own spot on the wall's Today holds, where the boats sit on the
// lane while a routine is open, and the crew's run of days. Pure (scripts/check-today.mjs).
//
// What this is built on, and how sure it is. Kids in one house compare themselves whether a
// screen helps them or not, and how that goes depends on what is being compared:
//   • Ranking brothers and sisters against each other (a scoreboard, first/second/third) tends
//     to lift the one who expects to win and sink the one who doesn't; work on classroom goal
//     structures finds cooperative goals do better on average than competitive ones, and a
//     group that earns something together (an "interdependent group contingency", the Good
//     Behavior Game) is one of the best-supported classroom methods. A family is not a
//     classroom: that part is a reasonable reading, not a tested fact about homes.
//   • So nothing here ranks anyone. A boat is as far along as the share of that kid's OWN list
//     that's done, so a five-year-old with four things and a nine-year-old with ten sail the
//     same water; boats that are level sit together; there is no first place, and what the wall
//     says out loud is that everyone made it. Kids will still see whose boat is ahead: that is
//     the pull, without a table that names who lost.
//   • What a kid races is the tide: the water on the lane is the time left. That is the same
//     "time you can see" the board always had (not a tested method; a picture of a clock).
// Say no more than that anywhere: never "proven", never "healthy competition".

import type { KioskChild, KioskChore, KioskState, KioskStoreItem } from "./types";
import { anyoneFor, choresFor, doneOn } from "./choreDay";
import { childDayStatus, type ChildDayStatus } from "./childStatus";
import { formatClock } from "./calendar";
import { activeGroundingFor } from "./grounding";
import { kidNow, type KidNow } from "./routineDay";
import { effectiveSchedule } from "./schedule";
import { trustedNow, tzOf } from "./time";
import { childRoutinesToday, doneToday, pickNowRoutineId, routineProgress, routineWindow } from "@/lib/lantern/day";

/* ── A kid's spot ─────────────────────────────────────────────────────────── */

/** A chore on a kid's spot: theirs, or one anyone can take. `fresh`: ticked a moment ago and not
 *  saved yet (it can still be taken back, so it stays where it was). */
export type SpotTodo = { chore: KioskChore; done: boolean; anyone: boolean; fresh: boolean };

/** What they're saving for: a goal, or the next reward they can't get yet. */
export type Saving = { label: string; icon: string | null; need: number; cost: number; goal: boolean };

export type SpotDay = {
  status: ChildDayStatus;
  /** Their routine is open this minute (it's on the board): the spot points there. */
  live: KidNow | null;
  /** Chores to tick right here: theirs, then ones anyone can take; what's done and saved is last. */
  todos: SpotTodo[];
  /** How many of those are still to do. */
  left: number;
  /** A routine they can still finish on their own screen: its time has passed, or it has none. */
  routine: { id: string; name: string; left: number; total: number } | null;
  /** The next routine that opens later today. */
  later: { name: string; at: string } | null;
  saving: Saving | null;
  grounded: boolean;
};

/** The key a wall uses for a check that isn't saved yet: who, then what. */
export const markKey = (memberId: string, choreId: string) => `${memberId}:${choreId}`;

/** What they're saving for. Nothing while rewards are paused, or once they can get everything. */
export function savingFor(items: readonly KioskStoreItem[] | null | undefined, childId: string, points: number): Saving | null {
  const mine = (items ?? []).filter((s) => s.enabled && (s.child_id === null || s.child_id === childId) && s.cost_points > 0);
  const pick = (s: KioskStoreItem, goal: boolean): Saving => ({ label: s.label, icon: s.emoji, need: s.cost_points - points, cost: s.cost_points, goal });
  // A goal they chose to save toward comes first; else the nearest thing still out of reach.
  const goal = mine.filter((s) => s.kind === "goal" && s.cost_points > points).sort((a, b) => a.sort_order - b.sort_order)[0];
  if (goal) return pick(goal, true);
  const next = mine.filter((s) => s.kind !== "goal" && s.cost_points > points).sort((a, b) => a.cost_points - b.cost_points || a.sort_order - b.sort_order)[0];
  return next ? pick(next, false) : null;
}

/** Everything a kid's spot shows. `pending`: checks on screen that aren't saved yet (`markKey`). */
export function spotDay(state: KioskState, child: KioskChild, pending: ReadonlySet<string> = new Set()): SpotDay {
  const tz = tzOf(state);
  const id = child.id;
  const mine = (choreId: string) => pending.has(markKey(id, choreId));
  // (Someone else has just ticked it: it isn't theirs to take any more.)
  const takenByOther = (choreId: string) => [...pending].some((k) => k.endsWith(`:${choreId}`) && !k.startsWith(`${id}:`));
  const done = doneOn(state, id);
  const todo = (chore: KioskChore, anyone: boolean): SpotTodo => {
    const saved = done.includes(chore.id);
    return { chore, done: saved || mine(chore.id), anyone, fresh: !saved && mine(chore.id) };
  };
  const all = [...choresFor(state, id).map((c) => todo(c, false)), ...anyoneFor(state, id).filter((c) => !takenByOther(c.id)).map((c) => todo(c, true))];
  // What's still to do leads; what's done goes to the end once it's saved (a check made a moment
  // ago stays put under the finger that made it).
  const todos = [...all.filter((t) => !t.done || t.fresh), ...all.filter((t) => t.done && !t.fresh)];

  const now = kidNow(state, child);
  const live = now && !now.finished ? now : null;
  const ticked = doneToday(state, id);
  const routines = childRoutinesToday(state, id, tz);
  let routine: SpotDay["routine"] = null;
  if (!live) {
    const pickId = pickNowRoutineId(state, routines, id, tz);
    const r = routines.find((x) => x.id === pickId);
    if (r && routineWindow(state, r, id, tz).kind !== "upcoming") {
      const p = routineProgress(state, r, ticked, id);
      if (!p.complete && p.total > 0) routine = { id: r.id, name: r.name, left: Math.max(1, p.total - p.done), total: p.total };
    }
  }
  const upcoming = routines
    .map((r) => ({ r, w: routineWindow(state, r, id, tz) }))
    .filter((x) => x.w.kind === "upcoming" && x.w.untilOpenMin != null)
    .sort((a, b) => (a.w.untilOpenMin ?? 0) - (b.w.untilOpenMin ?? 0))[0];
  const start = upcoming ? effectiveSchedule(upcoming.r, id, state.snapshot).start_time : null;
  const grounding = activeGroundingFor(state.snapshot.groundings, id, trustedNow(state));

  return {
    status: childDayStatus(state, id),
    live,
    todos,
    left: todos.filter((t) => !t.done).length,
    routine,
    later: upcoming && start ? { name: upcoming.r.name, at: formatClock(start) } : null,
    saving: grounding?.g.pause_rewards ? null : savingFor(state.snapshot.store_items, id, state.points[id] ?? 0),
    grounded: !!grounding,
  };
}

/* ── The lane: boats and the tide ─────────────────────────────────────────── */

/** Two boats this close along the lane are "level" (2 of 8 and 2 of 8). */
const LEVEL = 0.0005;

/**
 * Where each boat sits along the lane, 0 (the start) to 1 (the lighthouse), in the order given.
 * `shares` is how much of their own list each kid has done.
 *   • A boat that's further along is never drawn behind one that isn't.
 *   • Boats that are level sit together, overlapping, in the family's order (`together` apart).
 *   • Boats that aren't level are never closer than `apart`, so a lead can always be seen.
 *   • Nobody leaves the lane: at the lighthouse they moor in a row.
 */
export function lanePlaces(shares: readonly number[], opts: { together?: number; apart?: number } = {}): number[] {
  const n = shares.length;
  if (n === 0) return [];
  // (A crowded lane packs closer, so eight boats still fit on it.)
  const fit = Math.min(1, 1 / Math.max(1, (n - 1) * (opts.apart ?? 0.045)));
  const together = (opts.together ?? 0.032) * fit;
  const apart = (opts.apart ?? 0.045) * fit;
  const boats = shares.map((s, i) => ({ i, s: Math.max(0, Math.min(1, Number.isFinite(s) ? s : 0)), x: 0 })).sort((a, b) => a.s - b.s || a.i - b.i);
  const gap = (a: { s: number }, b: { s: number }) => (Math.abs(a.s - b.s) <= LEVEL ? together : apart);
  // Left to right: each boat where its share puts it, or just ahead of the one behind.
  boats.forEach((b, k) => {
    b.x = k === 0 ? b.s : Math.max(b.s, boats[k - 1].x + gap(boats[k - 1], b));
  });
  // Then back from the lighthouse: nobody past the end.
  for (let k = n - 1; k >= 0; k--) {
    const cap = k === n - 1 ? 1 : boats[k + 1].x - gap(boats[k], boats[k + 1]);
    if (boats[k].x > cap) boats[k].x = cap;
  }
  const out = new Array<number>(n).fill(0);
  for (const b of boats) out[b.i] = Math.round(Math.max(0, b.x) * 10000) / 10000;
  return out;
}

/** How far along the routine's time is, 0–1 (the water's edge on the lane). */
export function tideGone(leftMin: number, windowMin: number): number {
  return Math.max(0, Math.min(1, 1 - leftMin / Math.max(1, windowMin)));
}

/* ── The crew's run of days ───────────────────────────────────────────────── */

const dayNum = (key: string) => Math.round(Date.parse(`${key}T12:00:00Z`) / 86_400_000);

/**
 * How many days in a row EVERY kid finished a routine: the days all their runs share. It's alive
 * while the kid who finished longest ago did so today or yesterday. One kid is no crew (0).
 */
export function crewStreak(streaks: Record<string, { count: number; lastDate: string }> | undefined, kidIds: readonly string[], todayKey: string): number {
  if (kidIds.length < 2) return 0;
  let firstLast = Infinity;
  let lastStart = -Infinity;
  for (const id of kidIds) {
    const s = streaks?.[id];
    if (!s || s.count < 1 || !/^\d{4}-\d\d-\d\d$/.test(s.lastDate)) return 0;
    const last = dayNum(s.lastDate);
    firstLast = Math.min(firstLast, last);
    lastStart = Math.max(lastStart, last - s.count + 1);
  }
  const today = dayNum(todayKey);
  if (today - firstLast > 1 || firstLast > today) return 0;
  return Math.max(0, firstLast - lastStart + 1);
}

/** Everyone's day together: done and to do across every kid (the family's meter). */
export function crewTotals(state: KioskState): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const c of state.snapshot.children) {
    const s = childDayStatus(state, c.id);
    done += s.done;
    total += s.total;
  }
  return { done, total };
}
