// Harbor 3 — events → occurrences. One function every calendar surface shares (the wall, the
// phone, Today, the crons): give it the stored rows and a range of days, get back each concrete
// occurrence with its real start/end instant. Series expand in the event's own zone (so 9:00 stays
// 9:00 across DST), skipped dates (`exdates`) drop out, and an edited single date
// (`recurrence_parent_id` + `recurrence_date`) replaces the generated one. Pure.

import { partsInTz, wallTimeToUtcMs, dayKeyInTz, DEFAULT_TZ } from "@/lib/tz";
import { dayNum, dayNumOfKey, expandDays, keyOfDay, legacyToRRule, parseRRule, type RRule } from "./rrule";

export type CalEventLike = {
  id: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  rrule?: string | null;
  recurrence_rule?: string | null;
  exdates?: string[] | null;
  recurrence_parent_id?: string | null;
  recurrence_date?: string | null;
  tzid?: string | null;
  deleted_at?: string | null;
};

export type Occurrence<E extends CalEventLike = CalEventLike> = {
  /** Stable key: the row id, plus ":YYYY-MM-DD" for a generated instance of a series. */
  key: string;
  event: E;
  /** The series this belongs to (the master's id), or null for a one-off. */
  seriesId: string | null;
  /** True for an instance generated from a rule (not a stored row). */
  generated: boolean;
  allDay: boolean;
  startMs: number;
  /** Exclusive end. For an all-day occurrence: the family-zone midnight after its last day. */
  endMs: number;
  /** First and last local day it covers (inclusive), YYYY-MM-DD in the display zone. */
  startKey: string;
  endKey: string;
  /** For a series instance: the series date it stands for (what exdates/overrides name). */
  recurrenceKey: string | null;
};

/** The rule an event repeats by (its RRULE, else the first wall's legacy words). */
export function ruleOf(e: CalEventLike): RRule | null {
  return parseRRule(e.rrule) ?? legacyToRRule(e.recurrence_rule);
}

export function isRecurring(e: CalEventLike): boolean {
  return !e.recurrence_parent_id && ruleOf(e) !== null;
}

const pad = (n: number) => String(n).padStart(2, "0");

type Shape = {
  zone: string;
  startDay: number; // local day number of the first occurrence (in `zone`)
  startMin: number; // minutes into that day (timed only)
  durMs: number; // timed: duration; all-day: unused
  spanDays: number; // all-day: days covered (≥1); timed: days touched minus one, for range padding
};

function shapeOf(e: CalEventLike, displayTz: string): Shape | null {
  const startMs = Date.parse(e.starts_at);
  if (Number.isNaN(startMs)) return null;
  const zone = e.tzid || displayTz;
  const p = partsInTz(startMs, zone);
  const startDay = dayNum(p.year, p.month, p.day);
  const endMs = e.ends_at ? Date.parse(e.ends_at) : NaN;
  if (e.all_day) {
    let spanDays = 1;
    if (Number.isFinite(endMs) && endMs > startMs) {
      const q = partsInTz(endMs - 1, zone); // an end at midnight belongs to the day before
      spanDays = Math.max(1, dayNum(q.year, q.month, q.day) - startDay + 1);
    }
    return { zone, startDay, startMin: 0, durMs: 0, spanDays };
  }
  const durMs = Number.isFinite(endMs) && endMs > startMs ? endMs - startMs : 0;
  return { zone, startDay, startMin: p.hour * 60 + p.minute, durMs, spanDays: Math.ceil(durMs / 86_400_000) };
}

function occurrenceAt<E extends CalEventLike>(
  e: E,
  s: Shape,
  day: number,
  displayTz: string,
  seriesId: string | null,
  generated: boolean,
): Occurrence<E> {
  const dayKey = keyOfDay(day);
  if (e.all_day) {
    const startMs = wallTimeToUtcMs(`${dayKey}T00:00`, s.zone);
    const endMs = wallTimeToUtcMs(`${keyOfDay(day + s.spanDays)}T00:00`, s.zone);
    return {
      key: generated ? `${e.id}:${dayKey}` : e.id,
      event: e,
      seriesId,
      generated,
      allDay: true,
      startMs,
      endMs,
      startKey: dayKey,
      endKey: keyOfDay(day + s.spanDays - 1),
      recurrenceKey: generated ? dayKey : (e.recurrence_date ?? null),
    };
  }
  const startMs = generated
    ? wallTimeToUtcMs(`${dayKey}T${pad(Math.floor(s.startMin / 60))}:${pad(s.startMin % 60)}`, s.zone)
    : Date.parse(e.starts_at);
  const endMs = startMs + s.durMs;
  return {
    key: generated ? `${e.id}:${dayKey}` : e.id,
    event: e,
    seriesId,
    generated,
    allDay: false,
    startMs,
    endMs,
    startKey: dayKeyInTz(startMs, displayTz),
    endKey: dayKeyInTz(Math.max(startMs, endMs - 1), displayTz),
    recurrenceKey: generated ? dayKey : (e.recurrence_date ?? null),
  };
}

/** Every occurrence overlapping the local days [fromKey, toKey] (inclusive), sorted: all-day
 *  first per day, then by start. Deleted rows (and edits of deleted series) are ignored. */
export function eventsInRange<E extends CalEventLike>(
  events: readonly E[],
  fromKey: string,
  toKey: string,
  displayTz: string = DEFAULT_TZ,
): Occurrence<E>[] {
  const from = dayNumOfKey(fromKey);
  const to = dayNumOfKey(toKey);
  const live = events.filter((e) => !e.deleted_at);
  const deletedIds = new Set(events.filter((e) => e.deleted_at).map((e) => e.id));
  // Edited single dates of a series replace the generated instance for that date.
  const overridden = new Set<string>();
  for (const e of live) {
    if (e.recurrence_parent_id && e.recurrence_date) overridden.add(`${e.recurrence_parent_id}:${e.recurrence_date}`);
  }

  const out: Occurrence<E>[] = [];
  for (const e of live) {
    const s = shapeOf(e, displayTz);
    if (!s) continue;
    if (e.recurrence_parent_id) {
      if (deletedIds.has(e.recurrence_parent_id)) continue; // the series was deleted
      const o = occurrenceAt(e, s, s.startDay, displayTz, e.recurrence_parent_id, false);
      if (o.endKey >= fromKey && o.startKey <= toKey) out.push(o);
      continue;
    }
    const rule = ruleOf(e);
    if (!rule) {
      const o = occurrenceAt(e, s, s.startDay, displayTz, null, false);
      if (o.endKey >= fromKey && o.startKey <= toKey) out.push(o);
      continue;
    }
    // UNTIL bounds the series by its local date (a timed UNTIL also by its instant, below).
    let untilDay: number | null = null;
    let untilMs: number | null = null;
    if (rule.until) {
      if ("date" in rule.until) untilDay = dayNumOfKey(rule.until.date);
      else {
        untilMs = rule.until.ms;
        const q = partsInTz(untilMs, s.zone);
        untilDay = dayNum(q.year, q.month, q.day);
      }
    }
    const pad0 = s.spanDays + 1; // instances starting a little before the range can still reach into it
    const exdates = new Set(e.exdates ?? []);
    const days = expandDays(rule, s.startDay, { from: from - pad0, to: to + 1, untilDay });
    for (const day of days) {
      const k = keyOfDay(day);
      if (exdates.has(k) || overridden.has(`${e.id}:${k}`)) continue;
      const o = occurrenceAt(e, s, day, displayTz, e.id, true);
      if (untilMs !== null && o.startMs > untilMs) continue;
      if (o.endKey >= fromKey && o.startKey <= toKey) out.push(o);
    }
  }
  return out.sort((a, b) => (a.startKey === b.startKey ? Number(b.allDay) - Number(a.allDay) || a.startMs - b.startMs : a.startKey < b.startKey ? -1 : 1));
}

/** Occurrences on one local day (any that touch it). */
export function occurrencesOnDay<E extends CalEventLike>(events: readonly E[], dayKey: string, displayTz: string = DEFAULT_TZ): Occurrence<E>[] {
  return eventsInRange(events, dayKey, dayKey, displayTz);
}

/** Minutes of the day [start, end) an occurrence covers on `dayKey`, or null when it fills the
 *  day (all-day, or a middle day of a multi-day event). */
export function spanOnDay(o: Occurrence, dayKey: string, displayTz: string): { start: number; end: number } | null {
  if (o.allDay) return null;
  if (o.startKey !== dayKey && o.endKey !== dayKey) return null; // a middle day
  // Wall-clock minutes (not elapsed time), so 9:00 sits at 9:00 on a clock-change day too.
  const mins = (ms: number) => {
    const p = partsInTz(ms, displayTz);
    return p.hour * 60 + p.minute;
  };
  const start = o.startKey === dayKey ? mins(o.startMs) : 0;
  const end = o.endKey === dayKey ? (o.endMs > o.startMs ? mins(o.endMs - 1) + 1 : start) : 24 * 60;
  if (start === 0 && end >= 24 * 60) return null; // covers the whole day
  return { start, end: Math.min(24 * 60, Math.max(end, start)) };
}
