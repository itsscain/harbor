import type { KioskEvent } from "./types";
import { DEFAULT_TZ, dayKeyInTz, minutesIntoDayInTz, weekdayInTz, formatTimeInTz } from "@/lib/tz";
import { eventsInRange, spanOnDay } from "@/lib/calendar/expand";
import { dayOffOn, runsOnDayOff, type DayOff } from "./dayOff";

// Harbor 3: every "which events are on this day" question goes through the shared engine
// (lib/calendar/expand.ts — RFC 5545 repeats, skipped dates, moved dates, DST-correct). These
// keep their original signatures so the crons, Today and the phone's agenda all agree.

/**
 * Whether an event STARTS on `date` (a one-off on its day, or a repeat's occurrence), in the
 * family `tz` so it lands on the same calendar day on every device. For one row in isolation —
 * pass the whole list to eventsForDay so moved dates of a series are honoured.
 */
export function occursOn(event: KioskEvent, date: Date, tz: string = DEFAULT_TZ): boolean {
  const key = dayKeyInTz(date, tz);
  return eventsInRange([event], key, key, tz).some((o) => o.startKey === key);
}

/** Events that start on `date` (all-day first, then by time). A series' occurrence is
 *  returned as the series row (its time of day is the occurrence's). */
export function eventsForDay(events: KioskEvent[], date: Date, tz: string = DEFAULT_TZ): KioskEvent[] {
  const key = dayKeyInTz(date, tz);
  return eventsInRange(events, key, key, tz)
    .filter((o) => o.startKey === key)
    .map((o) => o.event);
}

/** Next `days` days (including today) that have at least one event. */
export function upcomingDays(
  events: KioskEvent[],
  days = 7,
  tz: string = DEFAULT_TZ,
): { date: Date; events: KioskEvent[] }[] {
  const out: { date: Date; events: KioskEvent[] }[] = [];
  const now = Date.now();
  for (let i = 0; i < days; i++) {
    const d = new Date(now + i * 86_400_000);
    const evs = eventsForDay(events, d, tz);
    if (evs.length) out.push({ date: d, events: evs });
  }
  return out;
}

/** Whether a routine runs today, given its days_of_week (0=Sun..6=Sat), in the family
 *  tz. Null/empty means "every day". */
export function runsToday(
  daysOfWeek: number[] | null | undefined,
  tz: string = DEFAULT_TZ,
  date = new Date(),
  /** A kid's routines also follow the family's days off (lib/kiosk/dayOff.ts). */
  off?: { list: DayOff[]; childId?: string | null } | null,
): boolean {
  if (!daysOfWeek || daysOfWeek.length === 0) return true;
  const weekday = weekdayInTz(date, tz);
  if (off?.list.length && dayOffOn(off.list, dayKeyInTz(date, tz), off.childId)) return runsOnDayOff(daysOfWeek, weekday);
  return daysOfWeek.includes(weekday);
}

function toMin(t: string): number {
  const [h, m] = t.split(":").map((n) => Number(n));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** Whether `nowMs` falls inside a routine's time window (its start_time..end_time, in
 *  the family tz). No window set (both null) → always available. Handles an overnight
 *  window (end before start). This is the time-LOCK the parent sets on a routine. */
export function withinWindow(
  routine: { start_time?: string | null; end_time?: string | null },
  nowMs: number,
  tz: string = DEFAULT_TZ,
): boolean {
  const s = routine.start_time;
  const e = routine.end_time;
  if (!s && !e) return true;
  const cur = minutesIntoDayInTz(nowMs, tz);
  const sm = s ? toMin(s) : 0;
  const em = e ? toMin(e) : 24 * 60;
  return sm <= em ? cur >= sm && cur < em : cur >= sm || cur < em;
}

/** "7:00 AM" — a "HH:MM[:SS]" clock string formatted for display. */
export function formatClock(t: string): string {
  const [h, m] = t.split(":").map((n) => Number(n));
  if (!Number.isFinite(h)) return t;
  const am = h < 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(Number.isFinite(m) ? m : 0).padStart(2, "0")} ${am ? "AM" : "PM"}`;
}

/** A routine's availability window as a label, or null if always available. */
export function windowLabel(routine: { start_time?: string | null; end_time?: string | null }): string | null {
  const s = routine.start_time;
  const e = routine.end_time;
  if (!s && !e) return null;
  if (s && e) return `${formatClock(s)} – ${formatClock(e)}`;
  if (s) return `from ${formatClock(s)}`;
  return `until ${formatClock(e as string)}`;
}

/** "opens at 7:00 AM" — the friendly opens-at phrase for an out-of-window routine. */
export function opensAtLabel(routine: { start_time?: string | null }): string | null {
  return routine.start_time ? `opens at ${formatClock(routine.start_time)}` : null;
}

/** Minutes until a routine's window opens / until it closes, in the family tz (§7). Either is
 *  null when not applicable (already open, no start, already closed). Handles an overnight
 *  window (end before start — parent-set or produced by a per-child offset) like withinWindow. */
export function windowCountdown(
  routine: { start_time?: string | null; end_time?: string | null },
  nowMs: number,
  tz: string = DEFAULT_TZ,
): { untilOpenMin: number | null; untilCloseMin: number | null } {
  const cur = minutesIntoDayInTz(nowMs, tz);
  const sm = routine.start_time ? toMin(routine.start_time) : null;
  const em = routine.end_time ? toMin(routine.end_time) : null;
  // Overnight (e.g. 21:00 → 01:00): open when cur >= sm OR cur < em.
  if (sm != null && em != null && sm > em) {
    if (cur >= sm) return { untilOpenMin: null, untilCloseMin: em + 1440 - cur }; // evening side
    if (cur < em) return { untilOpenMin: null, untilCloseMin: em - cur }; // after-midnight side
    return { untilOpenMin: sm - cur, untilCloseMin: null }; // daytime gap before it opens
  }
  const untilOpenMin = sm != null && cur < sm ? sm - cur : null;
  const open = (sm == null || cur >= sm) && (em == null || cur < em);
  const untilCloseMin = open && em != null ? em - cur : null;
  return { untilOpenMin, untilCloseMin };
}

/** "2h 15m" / "20m" / "now" — a friendly countdown from minutes (§7). */
export function formatCountdown(min: number): string {
  if (min <= 0) return "now";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function formatEventTime(event: KioskEvent, tz: string = DEFAULT_TZ): string {
  if (event.all_day) return "All day";
  return formatTimeInTz(new Date(event.starts_at), tz);
}

/** Everything on `date`: occurrences starting that day PLUS ones that span it (a 3-day trip
 *  shows on all three days). All-day first, then by start. */
export function eventsTouchingDay(events: KioskEvent[], date: Date, tz: string = DEFAULT_TZ): KioskEvent[] {
  const key = dayKeyInTz(date, tz);
  const seen = new Set<string>();
  const out: KioskEvent[] = [];
  for (const o of eventsInRange(events, key, key, tz)) {
    if (seen.has(o.event.id)) continue;
    seen.add(o.event.id);
    out.push(o.event);
  }
  return out;
}

/** An event's span on `date` in minutes-of-day, or null when it fills the day (all-day, or a
 *  middle day of a multi-day event). An event without an end gets a nominal hour. */
export function minutesOnDay(e: KioskEvent, date: Date, tz: string = DEFAULT_TZ): { start: number; end: number } | null {
  const key = dayKeyInTz(date, tz);
  const o = eventsInRange([e], key, key, tz)[0];
  if (!o) return null;
  const span = spanOnDay(o, key, tz);
  if (!span) return null;
  return o.endMs > o.startMs ? { start: span.start, end: Math.max(span.end, span.start + 15) } : { start: span.start, end: Math.min(24 * 60, span.start + 60) };
}
