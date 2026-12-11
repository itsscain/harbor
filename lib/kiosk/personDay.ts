// A grown-up's day on the wall: what's theirs today, what's done and WHEN, and the one thing
// that's next. For a parent it's a calm checklist; for a grandparent (or anyone who needs the
// record) it answers "did I already do that?". Pure. (Kids have their own engine: routineDay.ts.)

import type { KioskChore, KioskRoutine, KioskState, KioskStep } from "./types";
import { formatClock, runsToday } from "./calendar";
import { choresFor, claimableFor } from "./choreDay";
import { serviceDay, tzOf } from "./time";
import { minutesIntoDayInTz } from "@/lib/tz";

type Stamps = NonNullable<KioskState["doneAt"]>;
const stampKey = (memberId: string, ref: string) => `${memberId}:${ref}`;

/** Remember when something was checked off today (yesterday's times are dropped). A time from
 *  the server (`sure`) replaces the wall's own; otherwise the first time stands. */
export function withStamp(doneAt: KioskState["doneAt"], day: string, memberId: string, ref: string, iso: string, sure = false): Stamps {
  const at = doneAt?.day === day ? doneAt.at : {};
  const key = stampKey(memberId, ref);
  if (at[key] === iso || (at[key] && !sure)) return doneAt?.day === day ? doneAt : { day, at };
  return { day, at: { ...at, [key]: iso } };
}
export function withoutStamp(doneAt: KioskState["doneAt"], memberId: string, ref: string): KioskState["doneAt"] {
  const key = stampKey(memberId, ref);
  if (!doneAt || !(key in doneAt.at)) return doneAt;
  const at = { ...doneAt.at };
  delete at[key];
  return { day: doneAt.day, at };
}
/** When this was checked off today, if the wall knows. */
export function doneTime(s: KioskState, memberId: string, ref: string): string | null {
  return s.doneAt?.day === serviceDay(s) ? (s.doneAt.at[stampKey(memberId, ref)] ?? null) : null;
}

const minOf = (t: string | null | undefined): number | null => {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return Number.isFinite(h) ? h * 60 + (Number.isFinite(m) ? m : 0) : null;
};

export type DayItem = {
  id: string;
  label: string;
  icon: string | null;
  done: boolean;
  /** When it was checked off (ISO), if known. */
  at: string | null;
  step?: KioskStep;
  chore?: KioskChore;
};
/** now: its time is open · late: its time has passed with things left · any: no set time · later: hasn't started. */
export type DayPhase = "now" | "late" | "any" | "later";
export type DayGroup = {
  key: string;
  title: string;
  routine: KioskRoutine | null;
  start: number | null;
  end: number | null;
  phase: DayPhase;
  /** "until 9:00 AM" · "was due by 9:00 AM" · "starts at 2:00 PM" */
  hint: string | null;
  items: DayItem[];
};
export type PersonDay = {
  groups: DayGroup[];
  /** Chores anyone may do, still open. */
  anyone: KioskChore[];
  total: number;
  done: number;
  /** The one thing to do next: what's open now, then what's overdue, then anything, then later. */
  next: { item: DayItem; group: DayGroup } | null;
  /** The most recent thing done (with a known time). */
  last: DayItem | null;
};

/** Where a routine's time stands right now. The ONE rule — the wall, the phone's Today and the
 *  "running late" alert (lib/late.ts) all ask this, so they can never disagree. */
export function routinePhase(start: number | null, end: number | null, nowMin: number): DayPhase {
  const timed = start != null && end != null && end > start;
  if (!timed) return start != null && nowMin < start ? "later" : "any";
  return nowMin < start ? "later" : nowMin < end ? "now" : "late";
}

/** A grown-up's routines for today, in the order of the day. */
function routinesOf(s: KioskState, personId: string) {
  const tz = tzOf(s);
  return s.snapshot.routines
    .filter((r) => r.person_id === personId && r.active && runsToday(r.days_of_week, tz))
    .map((r) => ({ r, start: minOf(r.start_time), end: minOf(r.end_time), steps: s.snapshot.steps.filter((x) => x.routine_id === r.id).sort((a, b) => a.order_index - b.order_index) }))
    .filter((x) => x.steps.length > 0)
    .sort((a, b) => (a.start ?? 1e6) - (b.start ?? 1e6) || a.r.sort_order - b.r.sort_order);
}

export function personDay(s: KioskState, personId: string, nowMs: number): PersonDay {
  const today = serviceDay(s);
  const nowMin = minutesIntoDayInTz(nowMs, tzOf(s));
  const saved = s.personProgress?.[personId]?.date === today ? s.personProgress[personId].completed : [];
  const item = (id: string, label: string, icon: string | null, rest: Partial<DayItem>): DayItem => ({ id, label, icon, done: saved.includes(id), at: doneTime(s, personId, id), ...rest });

  const groups: DayGroup[] = routinesOf(s, personId).map(({ r, start, end, steps }) => {
    const items = steps.map((x) => item(x.id, x.label, x.icon, { step: x }));
    const open = items.some((i) => !i.done);
    const timed = start != null && end != null && end > start;
    const phase = routinePhase(start, end, nowMin);
    const hint =
      phase === "later" ? `starts at ${formatClock(r.start_time!)}` : !timed || !open ? null : phase === "now" ? `until ${formatClock(r.end_time!)}` : `was due by ${formatClock(r.end_time!)}`;
    return { key: r.id, title: r.name, routine: r, start, end, phase, hint, items };
  });
  const chores = choresFor(s, personId, today);
  if (chores.length) groups.push({ key: "chores", title: "Chores", routine: null, start: null, end: null, phase: "any", hint: null, items: chores.map((c) => item(c.id, c.title, c.icon, { chore: c })) });

  const all = groups.flatMap((g) => g.items);
  const order: DayPhase[] = ["now", "late", "any", "later"];
  let next: PersonDay["next"] = null;
  for (const phase of order) {
    const group = groups.find((g) => g.phase === phase && g.items.some((i) => !i.done));
    if (group) {
      next = { item: group.items.find((i) => !i.done)!, group };
      break;
    }
  }
  // (By the instant, not the text: the wall writes "…Z" and the server "…-05:00".)
  const timed = all.filter((i) => i.done && i.at).sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!));
  return { groups, anyone: claimableFor(s, personId), total: all.length, done: all.filter((i) => i.done).length, next, last: timed[0] ?? null };
}

/** "<personId>:<routineId>" for every grown-up's routine whose time is open now with something
 *  left — the wall wakes and rings softly when one opens, the same as for the kids. */
export function openPersonRoutines(s: KioskState, nowMs: number): string[] {
  const today = serviceDay(s);
  const nowMin = minutesIntoDayInTz(nowMs, tzOf(s));
  const out: string[] = [];
  for (const p of s.snapshot.people ?? []) {
    const saved = s.personProgress?.[p.id]?.date === today ? s.personProgress[p.id].completed : [];
    for (const { r, start, end, steps } of routinesOf(s, p.id)) {
      if (start == null || end == null || nowMin < start || nowMin >= end) continue;
      if (steps.some((x) => !saved.includes(x.id))) out.push(`${p.id}:${r.id}`);
    }
  }
  return out;
}

/** A grown-up's timed routines today, as the schedule sees them (routineDay's `routineBlocks`). */
export function personRoutineTimes(s: KioskState): { personId: string; name: string; start: number; end: number; done: number; total: number }[] {
  const today = serviceDay(s);
  const out: { personId: string; name: string; start: number; end: number; done: number; total: number }[] = [];
  for (const p of s.snapshot.people ?? []) {
    const saved = s.personProgress?.[p.id]?.date === today ? s.personProgress[p.id].completed : [];
    for (const { r, start, end, steps } of routinesOf(s, p.id)) {
      if (start == null || end == null || end <= start || end - start > 240) continue;
      out.push({ personId: p.id, name: r.name.trim(), start, end, done: steps.filter((x) => saved.includes(x.id)).length, total: steps.length });
    }
  }
  return out;
}
