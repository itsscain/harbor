// Per-child day status — the shared read behind the FAMILY hub's aura cards and the
// AMBIENT glance dots (Kiosk Overhaul §5.4 / §6.2). Pure; derives the same routine +
// chore progress ChildView shows, so the hub and the spoke never disagree.

import type { KioskState } from "./types";
import { formatClock, runsToday, windowCountdown } from "./calendar";
import { effectiveSchedule } from "./schedule";
import { trustedNow, tzOf, serviceDay } from "./time";
import { choresFor, familyChoreTotals } from "./choreDay";
import { activeGroundingFor, funPausedFor, stepPaused } from "./grounding";
import { kidNow } from "./routineDay";
import { childRoutinesToday, routineProgress, routineWindow as windowOf } from "@/lib/lantern/day";

export type ChildDayStatus = {
  total: number;
  done: number;
  pct: number;
  /** Next undone step/chore label — the "next: brush teeth" hint. */
  nextLabel: string | null;
  routineName: string | null;
  /** Glanceable state: in Anchor, on a Reset Day, done, mid-day, waiting for a routine
   *  window to open ("upcoming"), or nothing due. */
  state: "anchor" | "reset" | "done" | "active" | "upcoming" | "idle";
  hasTasks: boolean;
  /** When the next routine hasn't started yet and nothing else is doable: "at 2:15 PM". */
  opensLabel: string | null;
};

/** Household-wide chore progress for today — the cooperative teamwork meter
 *  (Kiosk Overhaul §8.2), never a leaderboard. */
export function familyChoreProgress(s: KioskState): { done: number; total: number; pct: number } {
  // Everyone's chores today — kids', grown-ups' and the Anyone list (Harbor 3 · P3).
  return familyChoreTotals(s);
}

export function childDayStatus(s: KioskState, childId: string): ChildDayStatus {
  const snap = s.snapshot;
  // Same service-day key completions are written under — hub cards match the wall.
  const today = serviceDay(s);
  const prog = s.progress[childId]?.date === today ? s.progress[childId].completed : [];
  const tz = tzOf(s);
  const now = trustedNow(s);

  // The routine that matters right now: one that's open with steps left, then the next one to
  // come, then one whose time slipped by, then one that's finished. (A morning nobody got to
  // never sits here all afternoon.)
  const child = snap.children.find((c) => c.id === childId);
  const open = child ? kidNow(s, child) : null;
  const ranked = childRoutinesToday(s, childId, tz)
    .map((r) => {
      const w = windowOf(s, r, childId, tz);
      const finished = routineProgress(s, r, prog, childId).complete;
      const rank = finished ? 4 : w.kind === "open" || w.kind === "none" ? 1 : w.kind === "upcoming" ? 2 : 3;
      return { r, rank, key: w.kind === "upcoming" ? (w.untilOpenMin ?? 0) : r.sort_order };
    })
    .sort((a, b) => a.rank - b.rank || a.key - b.key);
  const routine = open && !open.finished ? open.routine : ranked[0]?.r;
  const routineWindow = routine ? effectiveSchedule(routine, childId, snap) : null;

  const routineSteps = routine
    ? snap.steps
        .filter((st) => st.routine_id === routine.id)
        .sort((a, b) => a.order_index - b.order_index)
    : [];
  // Grounded: paused fun steps don't count toward the row's progress (lib/kiosk/grounding.ts).
  const funOff = funPausedFor(snap.groundings, childId);
  const stepList =
    routine?.type === "first_then"
      ? routineSteps.filter((st) => (st.step_type === "first" || st.step_type === "then") && !stepPaused(st, funOff))
      : routineSteps.filter((st) => st.step_type === "task" && !stepPaused(st, funOff));

  const chores = choresFor(s, childId, today);

  // Routine time-lock (§6.4): steps behind a window that hasn't opened aren't doable yet.
  // Chores have no window, so they stay available and keep the card "active".
  const opensIn = routineWindow ? windowCountdown(routineWindow, now, tz).untilOpenMin : null;
  const routineLocked = opensIn != null;

  const items = [
    ...stepList.map((st) => ({ id: st.id, label: st.label, locked: routineLocked })),
    ...chores.map((c) => ({ id: c.id, label: c.title, locked: false })),
  ];
  const total = items.length;
  const done = items.filter((it) => prog.includes(it.id)).length;
  const undone = items.filter((it) => !prog.includes(it.id));
  // Prefer an available-now next; fall back to any undone so the label stays meaningful.
  const nextAvailable = undone.find((it) => !it.locked);
  const next = nextAvailable ?? undone[0];
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  const inAnchor = (snap.corners ?? []).some((c) => c.child_id === childId && c.status === "active");
  const onReset = !!activeGroundingFor(snap.groundings, childId);

  // "Everything left is behind a closed window" → the day hasn't started yet, not idle.
  const waiting = routineLocked && undone.length > 0 && !nextAvailable;
  const opensLabel = waiting && routineWindow?.start_time ? `at ${formatClock(routineWindow.start_time)}` : null;

  let state: ChildDayStatus["state"];
  if (inAnchor) state = "anchor";
  else if (onReset) state = "reset";
  else if (total === 0) state = "idle";
  else if (done >= total) state = "done";
  else if (waiting) state = "upcoming";
  else state = "active";

  return {
    total,
    done,
    pct,
    nextLabel: next?.label ?? null,
    routineName: routine?.name ?? null,
    state,
    hasTasks: total > 0,
    opensLabel,
  };
}

export type PersonDayStatus = {
  total: number;
  done: number;
  pct: number;
  /** The routine still in progress (or the first one when all are done). */
  routineName: string | null;
  nextLabel: string | null;
  state: "done" | "active" | "idle";
};

/** A grown-up's (or older sibling's) day — their own routines only, NO points. Read with
 *  the same family-tz service day `completePersonStep` writes under. */
export function personDayStatus(s: KioskState, personId: string): PersonDayStatus {
  const snap = s.snapshot;
  const today = serviceDay(s);
  const tz = tzOf(s);
  const pp = s.personProgress?.[personId];
  const prog = pp?.date === today ? pp.completed : [];
  const routines = snap.routines
    .filter((r) => r.person_id === personId && r.active && runsToday(r.days_of_week, tz))
    .sort((a, b) => a.sort_order - b.sort_order);
  let total = 0;
  let done = 0;
  let routineName: string | null = null;
  let nextLabel: string | null = null;
  for (const r of routines) {
    const steps = snap.steps.filter((st) => st.routine_id === r.id).sort((a, b) => a.order_index - b.order_index);
    const undone = steps.filter((st) => !prog.includes(st.id));
    total += steps.length;
    done += steps.length - undone.length;
    if (!routineName && undone.length) {
      routineName = r.name;
      nextLabel = undone[0].label;
    }
  }
  // A grown-up's chores count too (Harbor 3 · P3) — checked off into the same personProgress.
  const chores = choresFor(s, personId, today);
  const undoneChores = chores.filter((c) => !prog.includes(c.id));
  total += chores.length;
  done += chores.length - undoneChores.length;
  if (!routineName && undoneChores.length) {
    routineName = "Chores";
    nextLabel = undoneChores[0].title;
  }
  if (!routineName && routines[0]) routineName = routines[0].name;
  return {
    total,
    done,
    pct: total > 0 ? Math.round((done / total) * 100) : 0,
    routineName,
    nextLabel,
    state: total === 0 ? "idle" : done >= total ? "done" : "active",
  };
}
