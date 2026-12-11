// A grown-up's routine that has run past its time: who Harbor tells, when, and in what words.
// Pure. "Late" is the wall's own rule (routinePhase in lib/kiosk/personDay.ts), so an alert can
// never disagree with what the wall and the phone's Today show. The sender is
// lib/notifications/late.ts (run by the pulse every 15 minutes).

import { formatClock } from "@/lib/kiosk/calendar";
import { routinePhase } from "@/lib/kiosk/personDay";

/** Wait this long after the time passes before telling anyone: they may be finishing up. */
export const LATE_GRACE_MIN = 5;
/** After this long it isn't news any more (and a job that was down doesn't send stale alerts). */
export const LATE_WINDOW_MIN = 120;
/** A wall that hasn't checked in for this long may be holding check-offs Harbor hasn't seen. */
export const WALL_QUIET_MIN = 10;

/** Whether the grown-ups' phones are told when this person's routine runs late. A grown-up
 *  decides per person (Family, on that person's page). Until someone does, it's on for a
 *  grandparent and for anyone using the larger, simpler screen, and off for everyone else:
 *  two parents don't need telling about each other. */
export function lateAlertOn(p: { role?: string | null; settings?: unknown }): boolean {
  const s = (p.settings ?? {}) as Record<string, unknown>;
  if (typeof s.lateAlert === "boolean") return s.lateAlert;
  return p.role === "grandparent" || s.easy === true;
}

/** Whether this person's steps take a press and hold on the wall (fx/HoldButton) instead of a
 *  tap. A grown-up decides per person; until someone does, it's on for anyone the family is
 *  told about (above) in a home with kids. A little one ticking Grandma's "Morning pills" would
 *  put a false time on her record and quiet the alert meant to catch exactly that. */
export function holdToCheckOn(p: { role?: string | null; settings?: unknown }, kidCount: number): boolean {
  const s = (p.settings ?? {}) as Record<string, unknown>;
  if (typeof s.holdToCheck === "boolean") return s.holdToCheck;
  return kidCount > 0 && lateAlertOn(p);
}

export type LateRoutine = {
  id: string;
  name: string;
  start_time: string | null;
  end_time: string | null;
  steps: { id: string; label: string; order_index: number }[];
};

export type LateFinding = {
  routineId: string;
  routineName: string;
  /** "HH:MM", when it was due by. */
  due: string;
  /** Minutes past that time. */
  lateMin: number;
  /** What's still to do, in order. */
  open: { id: string; label: string }[];
  total: number;
};

const minOf = (t: string | null | undefined): number | null => {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return Number.isFinite(h) ? h * 60 + (Number.isFinite(m) ? m : 0) : null;
};

/** One person's routines for one day (only the ones that run that day) and the steps they've
 *  checked off that day → the routines past their time with steps left, and the ones that are
 *  finished. `nowMin` is minutes into THAT day (so 20 past midnight, asked about yesterday, is 1460). */
export function routineStanding(routines: LateRoutine[], done: ReadonlySet<string>, nowMin: number): { late: LateFinding[]; finished: string[] } {
  const late: LateFinding[] = [];
  const finished: string[] = [];
  for (const r of routines) {
    const steps = [...r.steps].sort((a, b) => a.order_index - b.order_index);
    if (steps.length === 0) continue;
    const open = steps.filter((s) => !done.has(s.id));
    if (open.length === 0) {
      finished.push(r.id);
      continue;
    }
    const end = minOf(r.end_time);
    if (routinePhase(minOf(r.start_time), end, nowMin) !== "late") continue;
    late.push({ routineId: r.id, routineName: r.name, due: r.end_time!.slice(0, 5), lateMin: nowMin - end!, open: open.map((s) => ({ id: s.id, label: s.label })), total: steps.length });
  }
  return { late, finished };
}

/** Is this one worth a message right now? Past the grace, and still inside the window. */
export function lateIsNews(f: LateFinding): boolean {
  return f.lateMin >= LATE_GRACE_MIN && f.lateMin < LATE_WINDOW_MIN;
}

const list = (labels: string[]): string => {
  const [a, b] = labels;
  if (labels.length === 1) return a;
  if (labels.length === 2) return `${a} and ${b}`;
  return `${a}, ${b} and ${labels.length - 2} more`;
};

/** The words of the alert. `name` is null when the reader IS the person (their own phone).
 *  Plain and exact: what's open and when it was due, and nothing that reads like an alarm.
 *  Harbor is an organizer; it only knows what's been checked off. */
export function lateWords(name: string | null, f: LateFinding, wallLastSeen: string | null = null): { title: string; body: string } {
  const title = `${name ? `${name}: ` : ""}${f.routineName} is past its time`;
  let body = `Due by ${formatClock(f.due)}. Still to do: ${list(f.open.map((s) => s.label))}.`;
  // ("at 7:42 AM", or "on Dec 10" when it's been longer.)
  if (wallLastSeen) body += ` The wall last checked in ${wallLastSeen}, so a check-off there may not have reached Harbor yet.`;
  return { title, body };
}

/** …and the words when a routine Harbor said was late gets finished. */
export function doneWords(name: string | null, routineName: string, at: string | null): { title: string; body: string } {
  return { title: `${name ? `${name}: ` : ""}${routineName} is done`, body: at ? `Finished at ${at}.` : "Every step is checked off." };
}
