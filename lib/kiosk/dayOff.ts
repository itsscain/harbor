// Days off — no school today (a snow day, a sick day, a holiday) or a whole break. On a day off
// a kid's school-day routines rest and their weekend ones run instead; anything else keeps its
// own days (the Wednesday-night routine still happens on a Wednesday). Kept in
// household.settings.days_off, which reaches every wall with the rest of the settings. Pure.

export type DayOff = {
  /** Family dates, "YYYY-MM-DD", both included. */
  from: string;
  to: string;
  /** "Christmas break" */
  label?: string | null;
  /** Only these kids (a sick day). Nobody listed = everyone. */
  who?: string[] | null;
};

const KEY = /^\d{4}-\d{2}-\d{2}$/;

/** A tolerant read of household.settings.days_off. */
export function daysOffFrom(settings: Record<string, unknown> | null | undefined): DayOff[] {
  const raw = (settings ?? {}).days_off;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): DayOff[] => {
    if (!x || typeof x !== "object") return [];
    const d = x as Record<string, unknown>;
    if (typeof d.from !== "string" || typeof d.to !== "string" || !KEY.test(d.from) || !KEY.test(d.to) || d.to < d.from) return [];
    const who = Array.isArray(d.who) ? d.who.filter((w): w is string => typeof w === "string") : [];
    return [{ from: d.from, to: d.to, label: typeof d.label === "string" && d.label.trim() ? d.label.trim().slice(0, 40) : null, who: who.length ? who : null }];
  });
}

/** The day off covering `dayKey` for this kid. With no kid given: one that's for everyone. */
export function dayOffOn(list: DayOff[] | null | undefined, dayKey: string, childId?: string | null): DayOff | null {
  if (!list?.length) return null;
  return list.find((d) => d.from <= dayKey && dayKey <= d.to && (!d.who?.length || (!!childId && d.who.includes(childId)))) ?? null;
}

/** Does a routine with these days run on `weekday` (0 = Sunday) when it's a day off?
 *  A school-day routine (three or more weekdays, no weekend) rests. A weekend-only one runs.
 *  Anything else — every day, "not Wednesdays", Tuesday practice — keeps its own days. */
export function runsOnDayOff(days: number[] | null | undefined, weekday: number): boolean {
  if (!days || days.length === 0) return true;
  const set = new Set(days);
  const weekdays = [1, 2, 3, 4, 5].filter((d) => set.has(d)).length;
  const weekend = set.has(0) || set.has(6);
  if (!weekend && weekdays >= 3) return false;
  if (weekend && weekdays === 0) return true;
  return set.has(weekday);
}

/** What's worth keeping: nothing that's over, soonest first, a sane number of them. */
export function tidyDaysOff(list: DayOff[], todayKey: string): DayOff[] {
  return list
    .filter((d) => d.to >= todayKey)
    .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
    .slice(0, 24);
}

/** Take one day back out of the days off that are for everyone (a break keeps its other days). */
export function withoutDay(list: DayOff[], dayKey: string, nextDayKey: string, prevDayKey: string): DayOff[] {
  return list.flatMap((d): DayOff[] => {
    if (d.who?.length || dayKey < d.from || dayKey > d.to) return [d];
    const out: DayOff[] = [];
    if (d.from < dayKey) out.push({ ...d, to: prevDayKey });
    if (d.to > dayKey) out.push({ ...d, from: nextDayKey });
    return out;
  });
}

/** "Dec 21 – Jan 1" · "Today" · "Mon, Dec 22" */
export function dayOffSpan(d: DayOff, todayKey: string): string {
  const fmt = (k: string, withDay = false) =>
    new Date(`${k}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(withDay ? { weekday: "short" } : null) });
  if (d.from === d.to) return d.from === todayKey ? "Today" : fmt(d.from, true);
  return `${fmt(d.from)} – ${fmt(d.to)}`;
}
