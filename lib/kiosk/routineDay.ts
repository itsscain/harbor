// "Right now": which routines are happening this minute, for whom, and what each kid does next.
// The Today board (components/kiosk/wall/RightNow.tsx) and the wall's idle rules read this. Pure.

import type { KioskChild, KioskRoutine, KioskState, KioskStep } from "./types";
import { childRoutinesToday, doneToday, stepsFor } from "@/lib/lantern/day";
import { effectiveSchedule } from "./schedule";
import { formatClock, windowCountdown, withinWindow } from "./calendar";
import { activeGroundingFor, funPausedFor, stepPaused, stepsToFinish } from "./grounding";
import { trustedNow, tzOf } from "./time";
import { personRoutineTimes } from "./personDay";

/** A window longer than this isn't a "right now" (an all-day routine never takes over Today). */
const MAX_WINDOW_MIN = 240;

export type KidNow = {
  child: KioskChild;
  routine: KioskRoutine;
  /** Today's steps in order; a grounding's paused fun sits out. */
  steps: KioskStep[];
  /** Minutes until this kid's window closes, and how long the whole window is. */
  closesIn: number;
  windowMin: number;
  /** "8:00 AM" — when it closes. */
  closesAt: string;
  grounded: boolean;
  /** Nothing left that has to be done. */
  finished: boolean;
  /** Other routines of theirs that are open now too (offered once this one's finished). */
  also: KioskRoutine[];
};

export type NowBoard = {
  kids: KidNow[];
  /** Changes when a routine opens or closes (a new moment in the day). */
  key: string;
  /** "childId:routineId" of every open routine on the board. */
  ids: string[];
  /** Someone still has something to do. */
  live: boolean;
  /** The shared name ("School morning"), or null when kids are on different routines. */
  title: string | null;
};

const minOf = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

/** A routine's steps for a kid today, in order, without fun a grounding has paused. */
export function kidSteps(state: KioskState, childId: string, routine: KioskRoutine): KioskStep[] {
  const funOff = funPausedFor(state.snapshot.groundings, childId);
  const all = stepsFor(state, routine.id).filter((s) => !stepPaused(s, funOff));
  if (routine.type !== "first_then") return all.filter((s) => s.step_type === "task");
  const first = all.find((s) => s.step_type === "first");
  const then = all.find((s) => s.step_type === "then");
  return [first, then].filter((s): s is KioskStep => !!s);
}

export type StepPlan = {
  /** The one thing to do now, and what comes after it. */
  now: KioskStep | null;
  then: KioskStep | null;
  /** Everything that had to happen has happened. */
  finished: boolean;
  /** What's left is only fun ("Free time!") — it's the prize, not a to-do. */
  treat: KioskStep | null;
};

/** What a kid does next. A routine that ends in fun is finished when only the fun is left. */
export function stepPlan(steps: KioskStep[], done: readonly string[]): StepPlan {
  const left = steps.filter((s) => !done.includes(s.id));
  const needed = left.some((s) => !s.is_fun);
  if (!needed) return { now: null, then: null, finished: true, treat: left[0] ?? null };
  return { now: left[0], then: left[1] ?? null, finished: false, treat: null };
}

/** A kid's open routine this minute (one with a start and an end), or null. */
export function kidNow(state: KioskState, child: KioskChild): KidNow | null {
  const tz = tzOf(state);
  const now = trustedNow(state);
  const open = childRoutinesToday(state, child.id, tz)
    .map((routine) => ({ routine, w: effectiveSchedule(routine, child.id, state.snapshot) }))
    .filter(({ w }) => {
      if (!w.start_time || !w.end_time) return false;
      const len = (minOf(w.end_time) - minOf(w.start_time) + 1440) % 1440;
      return len > 0 && len <= MAX_WINDOW_MIN && withinWindow(w, now, tz);
    })
    .map((x) => ({ ...x, steps: kidSteps(state, child.id, x.routine) }))
    .filter((x) => x.steps.length > 0)
    // A routine made for certain days beats an every-day one; then whichever ends soonest.
    .sort((a, b) => {
      const days = (r: { w: { days_of_week: number[] | null } }) => (r.w.days_of_week?.length ? 0 : 1);
      return days(a) - days(b) || minOf(a.w.end_time!) - minOf(b.w.end_time!) || a.routine.sort_order - b.routine.sort_order;
    });
  const main = open[0];
  if (!main) return null;
  const done = doneToday(state, child.id);
  return {
    child,
    routine: main.routine,
    steps: main.steps,
    closesIn: windowCountdown(main.w, now, tz).untilCloseMin ?? 0,
    windowMin: (minOf(main.w.end_time!) - minOf(main.w.start_time!) + 1440) % 1440,
    closesAt: formatClock(main.w.end_time!),
    grounded: !!activeGroundingFor(state.snapshot.groundings, child.id, now),
    finished: stepPlan(main.steps, done).finished,
    also: open.slice(1).filter((x) => !stepPlan(x.steps, done).finished).map((x) => x.routine),
  };
}

/** The board for this minute, or null when no routine with a time is open. */
export function nowBoard(state: KioskState): NowBoard | null {
  const kids = [...state.snapshot.children]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => kidNow(state, c))
    .filter((k): k is KidNow => !!k);
  if (kids.length === 0) return null;
  const live = kids.some((k) => !k.finished);
  const ids = kids.map((k) => `${k.child.id}:${k.routine.id}`);
  const names = new Set(kids.map((k) => k.routine.name.trim().toLowerCase()));
  return { kids, key: ids.join("|"), ids, live, title: names.size === 1 ? kids[0].routine.name : null };
}

/** Once this step is done: is that the whole routine, and (for a grounded kid) the whole day? */
export function afterStep(state: KioskState, childId: string, routine: KioskRoutine, done: readonly string[]): { routineDone: boolean; dayDone: boolean } {
  const tz = tzOf(state);
  const funOff = funPausedFor(state.snapshot.groundings, childId);
  const dayDone = childRoutinesToday(state, childId, tz).every((r) => stepsToFinish(r, stepsFor(state, r.id), funOff).every((s) => done.includes(s.id)));
  return { routineDone: stepPlan(kidSteps(state, childId, routine), done).finished, dayDone };
}

/** One routine's time on today's schedule, for everyone who has it then (`kids` holds grown-ups
 *  too: `childId` is their member id, and `grownUp` says so). */
export type RoutineBlock = {
  key: string;
  name: string;
  start: number;
  end: number;
  kids: { childId: string; done: number; total: number; finished: boolean; grownUp?: boolean }[];
};

/** Today's routines as blocks of time ("School morning 6:30–8:00 · Ava, Leo"), in order. */
export function routineBlocks(state: KioskState): RoutineBlock[] {
  const tz = tzOf(state);
  const blocks = new Map<string, RoutineBlock>();
  for (const child of [...state.snapshot.children].sort((a, b) => a.sort_order - b.sort_order)) {
    const done = doneToday(state, child.id);
    for (const routine of childRoutinesToday(state, child.id, tz)) {
      const w = effectiveSchedule(routine, child.id, state.snapshot);
      if (!w.start_time || !w.end_time) continue;
      const start = minOf(w.start_time);
      const end = minOf(w.end_time);
      if (end <= start || end - start > MAX_WINDOW_MIN) continue;
      const steps = kidSteps(state, child.id, routine);
      if (steps.length === 0) continue;
      const key = `${routine.name.trim().toLowerCase()}|${start}`;
      const b = blocks.get(key) ?? { key, name: routine.name.trim(), start, end, kids: [] };
      b.end = Math.max(b.end, end);
      b.kids.push({ childId: child.id, done: steps.filter((s) => done.includes(s.id)).length, total: steps.length, finished: stepPlan(steps, done).finished });
      blocks.set(key, b);
    }
  }
  // A grown-up's own routine with a set time is part of the day too.
  for (const t of personRoutineTimes(state)) {
    const key = `${t.name.toLowerCase()}|${t.start}`;
    const b = blocks.get(key) ?? { key, name: t.name, start: t.start, end: t.end, kids: [] };
    b.end = Math.max(b.end, t.end);
    b.kids.push({ childId: t.personId, done: t.done, total: t.total, finished: t.done >= t.total, grownUp: true });
    blocks.set(key, b);
  }
  return [...blocks.values()].sort((a, b) => a.start - b.start || a.end - b.end);
}
