// Harbor 3 — the phone's event editor model: a stored event (+ the date that was tapped) → the
// form's starting values, and the repeat rule ↔ the editor's simple choices. Pure.

import { partsInTz } from "@/lib/tz";
import { civil, dayNum, dayNumOfKey, daysInMonth, keyOfDay, parseRRule, weekdayOf, legacyToRRule, type RRule } from "./rrule";

export type RepeatChoice = "none" | "daily" | "weekdays" | "weekly" | "biweekly" | "monthly" | "yearly" | "keep";
export type MonthlyMode = "date" | "nth" | "last";
export type EndsChoice = "never" | "on" | "after";

export type EditorEvent = {
  id: string | null;
  /** The tapped date of a repeating event (what "this event" / "following" mean). */
  occurrence: string | null;
  isSeries: boolean;
  isOverride: boolean;
  title: string;
  emoji: string | null;
  notes: string | null;
  location: string | null;
  who: string[];
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  repeat: RepeatChoice;
  days: number[];
  monthlyMode: MonthlyMode;
  ends: EndsChoice;
  untilDate: string;
  count: number;
  /** A rule the simple choices can't show (kept as is unless changed). */
  rawRule: string | null;
  countdown: boolean;
  isPrivate: boolean;
  /** The connected Google calendar it lives in (null = Harbor only). */
  calendarId: string | null;
};

type StoredEvent = {
  id: string;
  title: string;
  emoji: string | null;
  notes?: string | null;
  location: string | null;
  assignee_ids?: string[] | null;
  child_id?: string | null;
  all_day: boolean;
  starts_at: string;
  ends_at: string | null;
  rrule?: string | null;
  recurrence_rule?: string | null;
  recurrence_parent_id?: string | null;
  tzid?: string | null;
  is_countdown: boolean;
  is_private?: boolean | null;
  source_id?: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");

function localParts(ms: number, tz: string) {
  const p = partsInTz(ms, tz);
  return { key: keyOfDay(dayNum(p.year, p.month, p.day)), time: `${pad(p.hour)}:${pad(p.minute)}` };
}

/** Is `key` the last such weekday of its month (so "the last Tuesday" makes sense)? */
export function isLastWeekdayOfMonth(key: string): boolean {
  const c = civil(dayNumOfKey(key));
  return c.d + 7 > daysInMonth(c.y, c.m);
}

/** "3rd" for the weekday-of-month ordinal of a date. */
export function nthOfMonth(key: string): number {
  return Math.ceil(civil(dayNumOfKey(key)).d / 7);
}

/** The simple choices that describe a rule, or "keep" when they can't. */
export function choicesFromRule(rule: RRule | null, startKey: string): Pick<EditorEvent, "repeat" | "days" | "monthlyMode" | "ends" | "untilDate" | "count" | "rawRule"> {
  const base = { days: [weekdayOf(dayNumOfKey(startKey))], monthlyMode: "date" as MonthlyMode, ends: "never" as EndsChoice, untilDate: "", count: 10, rawRule: null };
  if (!rule) return { ...base, repeat: "none" };
  const ends =
    rule.until && "date" in rule.until
      ? { ends: "on" as EndsChoice, untilDate: rule.until.date }
      : rule.until
        ? { ends: "on" as EndsChoice, untilDate: new Date(rule.until.ms).toISOString().slice(0, 10) }
        : rule.count
          ? { ends: "after" as EndsChoice, count: rule.count }
          : {};
  const plain = (rule.byDay ?? []).filter((d) => d.n === undefined).map((d) => d.wd);
  const simple = !rule.byMonth?.length && !rule.bySetPos?.length;
  if (rule.freq === "DAILY" && rule.interval === 1 && !rule.byDay?.length && simple && !rule.byMonthDay?.length)
    return { ...base, ...ends, repeat: "daily" };
  if (rule.freq === "WEEKLY" && simple && plain.length === (rule.byDay?.length ?? 0)) {
    if (rule.interval === 1 && plain.length === 5 && [1, 2, 3, 4, 5].every((d) => plain.includes(d))) return { ...base, ...ends, repeat: "weekdays" };
    if (rule.interval === 1 || rule.interval === 2)
      return { ...base, ...ends, repeat: rule.interval === 1 ? "weekly" : "biweekly", days: plain.length ? plain : base.days };
  }
  if (rule.freq === "MONTHLY" && rule.interval === 1 && simple) {
    const ord = rule.byDay?.length === 1 ? rule.byDay[0] : null;
    if (ord?.n === -1) return { ...base, ...ends, repeat: "monthly", monthlyMode: "last" };
    if (ord?.n && ord.n > 0) return { ...base, ...ends, repeat: "monthly", monthlyMode: "nth" };
    if (!rule.byDay?.length) return { ...base, ...ends, repeat: "monthly", monthlyMode: "date" };
  }
  if (rule.freq === "YEARLY" && rule.interval === 1 && !rule.byDay?.length && !rule.bySetPos?.length) return { ...base, ...ends, repeat: "yearly" };
  return { ...base, repeat: "keep", rawRule: null };
}

/** A stored event + the tapped date → the editor's values (dates/times in the family zone). */
export function editorFromEvent(e: StoredEvent, occurrence: string | null, tz: string): EditorEvent {
  const zone = e.tzid || tz;
  const startMs = Date.parse(e.starts_at);
  const endMs = e.ends_at ? Date.parse(e.ends_at) : startMs + 3_600_000;
  const s = localParts(startMs, zone);
  let startDate = s.key;
  let endDate = e.all_day ? localParts(Math.max(startMs, endMs - 1), zone).key : localParts(endMs, zone).key;
  const endTime = localParts(endMs, zone).time;
  const rule = e.recurrence_parent_id ? null : (parseRRule(e.rrule) ?? legacyToRRule(e.recurrence_rule));
  // Editing a repeat from a later date shows that date (and keeps the event's length).
  if (rule && occurrence && occurrence !== startDate) {
    const shift = dayNumOfKey(occurrence) - dayNumOfKey(startDate);
    startDate = occurrence;
    endDate = keyOfDay(dayNumOfKey(endDate) + shift);
  }
  const choices = choicesFromRule(rule, s.key);
  return {
    id: e.id,
    occurrence: rule ? (occurrence ?? s.key) : null,
    isSeries: !!rule,
    isOverride: !!e.recurrence_parent_id,
    title: e.title,
    emoji: e.emoji,
    notes: e.notes ?? null,
    location: e.location,
    who: e.assignee_ids?.length ? e.assignee_ids : e.child_id ? [e.child_id] : [],
    allDay: e.all_day,
    startDate,
    startTime: e.all_day ? "09:00" : s.time,
    endDate,
    endTime: e.all_day ? "10:00" : endTime,
    ...choices,
    rawRule: choices.repeat === "keep" ? (e.rrule ?? null) : null,
    countdown: e.is_countdown,
    isPrivate: !!e.is_private,
    calendarId: e.source_id ?? null,
  };
}

/** A blank event on `dateKey` (at the next round hour when it's today). */
export function blankEvent(dateKey: string, nowMs: number, tz: string, who: string[] = [], calendarId: string | null = null): EditorEvent {
  const now = localParts(nowMs, tz);
  const h = now.key === dateKey ? Math.min(22, Number(now.time.slice(0, 2)) + 1) : 9;
  return {
    id: null,
    occurrence: null,
    isSeries: false,
    isOverride: false,
    title: "",
    emoji: null,
    notes: null,
    location: null,
    who,
    allDay: false,
    startDate: dateKey,
    startTime: `${pad(h)}:00`,
    endDate: dateKey,
    endTime: `${pad(h + 1)}:00`,
    ...choicesFromRule(null, dateKey),
    countdown: false,
    isPrivate: false,
    calendarId,
  };
}
