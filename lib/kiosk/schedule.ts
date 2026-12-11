// Family-wide scheduling (Routines & App P2 §2/§4) — the per-child resolution seam.
// A routine's schedule for a child resolves in order: per-child override (time offset /
// disable) → the referenced schedule template → the routine's own fields. Pure functions
// over the snapshot, so the kiosk and the hub can never disagree; the result is a plain
// { start_time, end_time, days_of_week } object every calendar.ts helper already accepts.

import type { KioskGrounding, KioskRoutine, KioskSnapshot } from "./types";
import { activeGroundingFor } from "./grounding";

export type EffectiveSchedule = {
  start_time: string | null;
  end_time: string | null;
  days_of_week: number[] | null;
  /** The parent disabled this shared routine for this child (§2.3). */
  disabled: boolean;
  /** Minutes sooner this opens today because the child is grounded (their "bedtime when
   *  grounded"); 0 otherwise. The times above already include it. */
  earlier: number;
};

/** What a schedule is resolved against: the templates and per-child changes — and, for a grounded
 *  child's earlier bedtime, the kids' settings and who's grounded. */
export type ScheduleContext = Pick<KioskSnapshot, "schedule_templates" | "routine_child_overrides"> & {
  children?: { id: string; settings?: unknown }[];
  groundings?: KioskGrounding[];
  /** Server callers pass the kids grounded today by the FAMILY's day (the wall works it out itself). */
  grounded?: string[];
};

const clockMin = (t: unknown): number | null => {
  if (typeof t !== "string") return null;
  const [h, m] = t.split(":").map(Number);
  return Number.isFinite(h) ? h * 60 + (Number.isFinite(m) ? m : 0) : null;
};

/** Reads as a going-to-bed routine ("Bedtime", "Wind-down", "Lights out"). Not "Awana night". */
const BEDTIME_NAME = /bed|sleep|wind.?down|lights.?out|pajama/i;

/** A grounded child goes to bed sooner — if a grown-up gave them a "bedtime when grounded". How
 *  many minutes sooner THIS routine opens: (their bedtime) − (their grounded bedtime), and only for
 *  the routine that IS bedtime: its time holds their usual bedtime, or it's a bedtime routine by
 *  name that finishes just before it. So an early-evening routine that happens to end near bedtime
 *  doesn't move, nor the late routine after a night out, nor the morning. */
export function groundedBedtimeShift(ctx: ScheduleContext, childId: string, start: string | null, end: string | null, name = ""): number {
  if (!start || !end) return 0;
  const s = (ctx.children?.find((c) => c.id === childId)?.settings ?? {}) as Record<string, unknown>;
  const bed = clockMin(s.bedtime);
  const early = clockMin(s.groundedBedtime);
  if (bed == null || early == null || early >= bed) return 0;
  const grounded = ctx.grounded ? ctx.grounded.includes(childId) : !!activeGroundingFor(ctx.groundings, childId);
  if (!grounded) return 0;
  const a = clockMin(start)!;
  const b = clockMin(end)!;
  if (b <= a) return 0;
  const holdsIt = a <= bed && bed < b;
  const endsJustBefore = b <= bed && bed <= b + 45 && BEDTIME_NAME.test(name);
  if (!holdsIt && !endsJustBefore) return 0;
  return Math.min(bed - early, a);
}

/** Whether a routine belongs on `childId`'s wall — their own, or shared + assigned (§2.1). */
export function routineForChild(r: KioskRoutine, childId: string): boolean {
  if (r.scope === "shared") return (r.assigned_child_ids ?? []).includes(childId);
  return r.child_id === childId;
}

/** "HH:MM[:SS]" + offset minutes → "HH:MM", wrapped within the day. */
export function shiftClock(t: string, offsetMin: number): string {
  const [h, m] = t.split(":").map((n) => Number(n));
  const total =
    ((((Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0) + Math.round(offsetMin)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** The child's effective window for a routine (§4: override → template → own schedule). */
export function effectiveSchedule(
  r: KioskRoutine,
  childId: string | null,
  snap: ScheduleContext,
): EffectiveSchedule {
  const tpl = r.schedule_template_id
    ? (snap.schedule_templates ?? []).find((t) => t.id === r.schedule_template_id)
    : undefined;
  // A referenced template owns the whole window (start/end/days) — edit it once,
  // every routine pointing at it moves together (§2.2).
  let start = tpl ? tpl.start_time : r.start_time;
  let end = tpl ? tpl.end_time : r.end_time;
  const days = (tpl ? tpl.days_of_week : r.days_of_week) ?? null;
  const ov = childId
    ? (snap.routine_child_overrides ?? []).find((o) => o.routine_id === r.id && o.child_id === childId)
    : undefined;
  if (ov?.time_offset_min) {
    if (start) start = shiftClock(start, ov.time_offset_min);
    if (end) end = shiftClock(end, ov.time_offset_min);
  }
  const earlier = childId ? groundedBedtimeShift(snap, childId, start ?? null, end ?? null, r.name) : 0;
  if (earlier) {
    start = shiftClock(start!, -earlier);
    end = shiftClock(end!, -earlier);
  }
  return {
    start_time: start ?? null,
    end_time: end ?? null,
    days_of_week: days,
    disabled: ov ? !ov.enabled : false,
    earlier,
  };
}
