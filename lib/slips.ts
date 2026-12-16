// Slips, and the bin. ONE set of rules, read by the wall, the phone and the server (the pulse).
// Pure: it never reads a clock or the network; whoever calls passes `now` and the family's zone.
//
// A SLIP is a rule broken or a thing forgotten ("Plate left out"). A grown-up logs it; the kid
// sees it on their OWN screen with what makes it right, and says when it is. It has a LEVEL:
// small (forgot it, left it undone), a rule (broke a house rule) or serious (hurt someone, broke
// something on purpose, didn't tell the truth). By itself a slip is a record. What it SETS OFF
// is the family's plan (lib/discipline.ts; off until a family switches it on), and how the day
// went is the day's score (lib/grade.ts), which is what decides a good day.
//
// THE BIN is where a kid's thing waits when a grown-up takes it away. It always has a clock:
// an exact time it comes back, and sooner when everything is made right if the grown-up chose
// that. Nothing is open-ended and nothing makes it longer.
//
// HOW SURE THE RESEARCH IS (checked 2026-12; say no more than this anywhere):
// · A few named daily goals with a reward for meeting them (the "daily report card") are well
//   supported for school behavior with rewards at home; a home-only version is less tested.
// · Mild, immediate consequences work in the short term alongside rewards, not instead of them.
//   So praise has a button as easy as a slip, and the phone says when slips outnumber it. No
//   number of praises per correction is established; none is quoted.
// · Showing a kid a list of their mistakes is NOT tested. Shaming and public display are called
//   harmful, so slips are private to the kid's own screen unless a family switches the Today
//   board on, the screen shows what to do next rather than a ledger, and a slip nobody fixed
//   lapses after three days.
// · Taking a thing away: expert advice is brief, announced, with a known end ("the rest of the
//   day"); nobody has tested durations, and longer is not better. So: a short clock, always.
// · A kid who FORGETS does better with a cue where it happens than with a consequence. So a
//   small slip costs nothing when it's logged, and one that keeps happening offers to become a
//   routine step.
// · None of this is a treatment, and the log is a family's notes, not a measurement.

import { dayKeyInTz, formatInTz, formatTimeInTz, minutesIntoDayInTz } from "@/lib/tz";
import { sig } from "@/lib/signal-colors";

export type Slip = {
  id: string;
  child_id: string;
  rule_id?: string | null;
  /** What happened, in the words it had when it was logged. */
  label: string;
  emoji: string | null;
  /** What makes it right. (null on a row with nothing to fix: it just counts.) */
  fix: string | null;
  /** 1 small · 2 a rule · 3 serious (rows from before levels are small). */
  level?: number | null;
  happened_at: string;
  fixed_at: string | null;
  fixed_by?: string | null;
  /** A grown-up looked and said "not yet". */
  sent_back_at?: string | null;
  via?: string | null;
  deleted_at?: string | null;
};

export type BinItem = {
  id: string;
  child_id: string;
  name: string;
  emoji: string | null;
  /** Shown to the kid. */
  reason: string | null;
  /** The exact time it comes back. */
  ends_at: string;
  /** It comes back sooner, once everything is made right. */
  early_on_fix: boolean;
  started_at: string;
  returned_at: string | null;
  returned_how?: string | null;
  deleted_at?: string | null;
};

/** Something a kid has that could go in the bin (children.settings.things). */
export type Thing = { id: string; name: string; pic: string | null };

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** What the phone's patterns cover, and how long slips stay "in use" for a family. */
export const SLIP_WINDOW_DAYS = 14;
/** How long a slip nobody fixed stays on the kid's screen. Then it lapses (the record stays). */
export const SLIP_OPEN_DAYS = 3;
/** Never more than this many slips for one kid in a day (the database holds the same line). */
export const SLIP_DAY_MOST = 8;
/** From this many in a day the phone says it may be a hard day, and offers a calm breath. */
export const SLIP_HARD_DAY = 5;
/** Things in the bin at once: one decision, one clock. */
export const BIN_MOST = 3;
/** The longest a thing can be set to stay in the bin. */
export const BIN_LONGEST_MS = 3 * DAY;
export const THINGS_MOST = 12;
export const FOCUS_MOST = 4;
/** What makes it right, when nobody wrote anything better. */
export const SLIP_FIX_DEFAULT = "Talk it over with a grown-up.";
/** Slips aren't for a kid younger than this. */
export const SLIP_YOUNGEST = 4;

export type SlipLevel = 1 | 2 | 3;
/** The three levels, in a grown-up's words. */
export const SLIP_LEVELS: { level: SlipLevel; name: string; hint: string }[] = [
  { level: 1, name: "Small", hint: "Forgot it, or left it undone" },
  { level: 2, name: "A rule", hint: "Broke a house rule" },
  { level: 3, name: "Serious", hint: "Hurt someone, broke something on purpose, didn't tell the truth" },
];
export const slipLevel = (s: { level?: number | null }): SlipLevel => (s.level === 3 ? 3 : s.level === 2 ? 2 : 1);

/** A slip wears its level's color, the way a classroom chart does: yellow for a small one,
 *  orange for a broken rule, red for a serious one. Made right, it turns green. The same colors
 *  on the wall and the phone (lib/signal-colors.ts), and never the only cue: the level is always
 *  written too. */
export const SLIP_COLOR: Record<SlipLevel, string> = { 1: sig("yellow"), 2: sig("orange"), 3: sig("red") };
export const SLIP_RIGHT_COLOR = sig("green");
/** The color a slip shows right now. */
export const slipColor = (s: { level?: number | null; fixed_at?: string | null }): string => (s.fixed_at ? SLIP_RIGHT_COLOR : SLIP_COLOR[slipLevel(s)]);

// ── Settings ─────────────────────────────────────────────────────────────────────────────────

export type SlipSettings = {
  things: Thing[];
  /** The few named slips this kid is working on (house_rules ids). */
  focus: string[];
};

/** children.settings → the slip settings, made safe. */
export function readSlipSettings(settings: unknown): SlipSettings {
  const s = (settings ?? {}) as Record<string, unknown>;
  const things: Thing[] = [];
  if (Array.isArray(s.things)) {
    for (const t of s.things as unknown[]) {
      const v = (t ?? {}) as Record<string, unknown>;
      const name = typeof v.name === "string" ? v.name.trim().slice(0, 40) : "";
      const id = typeof v.id === "string" ? v.id.slice(0, 40) : "";
      if (!name || !id || things.some((x) => x.id === id || x.name.toLowerCase() === name.toLowerCase())) continue;
      things.push({ id, name, pic: typeof v.pic === "string" && v.pic ? v.pic.slice(0, 16) : null });
      if (things.length >= THINGS_MOST) break;
    }
  }
  const focus = Array.isArray(s.slipFocus) ? [...new Set((s.slipFocus as unknown[]).filter((x): x is string => typeof x === "string" && x.length > 0))].slice(0, FOCUS_MOST) : [];
  return { things, focus };
}

/** households.settings: do slips show on the wall's shared Today board? Off unless a family
 *  switches it on: one kid's slips in front of the others is the part sources warn about. */
export const slipsOnBoard = (householdSettings: unknown): boolean => ((householdSettings ?? {}) as Record<string, unknown>).slipsOnBoard === true;

/** Old enough for slips (no birthday on file = yes). */
export function slipsAllowed(birthday: string | null | undefined, now: number): boolean {
  if (!birthday) return true;
  const b = Date.parse(`${birthday.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(b)) return true;
  const d = new Date(now);
  const born = new Date(b);
  let age = d.getUTCFullYear() - born.getUTCFullYear();
  if (d.getUTCMonth() < born.getUTCMonth() || (d.getUTCMonth() === born.getUTCMonth() && d.getUTCDate() < born.getUTCDate())) age--;
  return age >= SLIP_YOUNGEST;
}

// ── Days ─────────────────────────────────────────────────────────────────────────────────────

/** A day key some days on (or back): calendar arithmetic, so it never trips on a clock change. */
export function addDays(dayKey: string, n: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + n)).toISOString().slice(0, 10);
}

const live = (s: Slip) => !s.deleted_at;

/** One kid's slips, newest first. */
export function slipsOf<T extends Slip>(slips: T[] | undefined, childId: string): T[] {
  return (slips ?? []).filter((s) => s.child_id === childId && live(s)).sort((a, b) => (a.happened_at < b.happened_at ? 1 : -1));
}

/** The family day a slip belongs to. */
export const slipDay = (s: Slip, tz: string): string => dayKeyInTz(Date.parse(s.happened_at), tz);

/** One kid's slips on one family day, newest first. */
export function slipsOn<T extends Slip>(slips: T[] | undefined, childId: string, dayKey: string, tz: string): T[] {
  return slipsOf(slips, childId).filter((s) => slipDay(s, tz) === dayKey);
}

/** Still to make right: it has a fix, nobody has marked it, and it's from the last three days.
 *  Oldest first, so the list reads in the order things happened. */
export function openSlips<T extends Slip>(slips: T[] | undefined, childId: string, now: number): T[] {
  return slipsOf(slips, childId)
    .filter((s) => !!s.fix && !s.fixed_at && now - Date.parse(s.happened_at) < SLIP_OPEN_DAYS * DAY)
    .reverse();
}

/** A family is using slips while any kid has one from the last two weeks. While it is, every
 *  kid's day is scored (lib/grade.ts), so the one who never slips isn't the one left out. */
export function slipsInUse(slips: Slip[] | undefined, now: number): boolean {
  return (slips ?? []).some((s) => live(s) && now - Date.parse(s.happened_at) < SLIP_WINDOW_DAYS * DAY);
}

export type DayTally = {
  key: string;
  count: number;
  /** Of those: made right, and still to make right. */
  fixed: number;
  open: number;
};

/** One kid's day, counted. Every slip of the day counts, made right or not: fixing one is how
 *  it gets put right, not how it gets erased. */
export function tallyDay(slips: Slip[] | undefined, childId: string, dayKey: string, tz: string): DayTally {
  const day = slipsOn(slips, childId, dayKey, tz);
  return { key: dayKey, count: day.length, fixed: day.filter((s) => !!s.fixed_at).length, open: day.filter((s) => !!s.fix && !s.fixed_at).length };
}

export type WeekDay = DayTally & {
  today: boolean;
  /** "M", "T"… */
  letter: string;
};

/** The letter a day goes by ("M", "T"…). */
export const dayLetter = (dayKey: string): string => formatInTz(Date.parse(`${dayKey}T12:00:00Z`), "UTC", { weekday: "narrow" });

/** The last `n` family days, oldest first, today last. */
export function lastDays(slips: Slip[] | undefined, childId: string, todayKey: string, tz: string, n = 7): WeekDay[] {
  const mine = slipsOf(slips, childId);
  const out: WeekDay[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = addDays(todayKey, -i);
    out.push({ ...tallyDay(mine, childId, key, tz), today: i === 0, letter: dayLetter(key) });
  }
  return out;
}

// ── The evening check ────────────────────────────────────────────────────────────────────────

const hm = (v: unknown): number | null => {
  if (typeof v !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(v);
  if (!m) return null;
  const n = Number(m[1]) * 60 + Number(m[2]);
  return n >= 0 && n < 1440 ? n : null;
};

/** The minute of the family's day a kid's day is settled: half an hour before their bedtime
 *  (never before 5 PM or after 9 PM), or 7 PM when no bedtime is set. The same evening, so the
 *  kid sees it before bed: the day's stars are given, and a small slip still left undone costs
 *  what the family's plan says. */
export function goodDayMinute(childSettings: unknown): number {
  const bed = hm(((childSettings ?? {}) as Record<string, unknown>).bedtime);
  if (bed == null) return 19 * 60;
  return Math.max(17 * 60, Math.min(21 * 60, bed - 30));
}

// ── The bin ──────────────────────────────────────────────────────────────────────────────────

export type BinCtx = { slips: Slip[] | undefined; now: number };

export type BinStatus = {
  item: BinItem;
  /** Still in the bin. */
  held: boolean;
  /** The moment its time comes. */
  backAt: number;
  /** It can come back sooner, and how many slips are still to make right for that. */
  early: boolean;
  left: number;
};

/** Where one thing stands. A row says it's back (`returned_at`) once a grown-up or the server
 *  has marked it; before that the rule itself decides, so a wall that's offline, or a clock
 *  that reached the time a minute ago, still shows the truth. Coming back sooner needs both:
 *  something made right since it went in, and nothing left to make right (bin_settle, 0100). */
export function binStatus(item: BinItem, ctx: BinCtx): BinStatus {
  const backAt = Date.parse(item.ends_at);
  const base = { item, backAt, early: false, left: 0 };
  if (item.returned_at || item.deleted_at) return { ...base, held: false };
  if (!(ctx.now < backAt)) return { ...base, held: false };
  if (!item.early_on_fix) return { ...base, held: true };
  const left = openSlips(ctx.slips, item.child_id, ctx.now).length;
  const went = Date.parse(item.started_at);
  const fixedSince = slipsOf(ctx.slips, item.child_id).some((s) => s.fixed_at && Date.parse(s.fixed_at) >= went);
  return { ...base, early: true, left, held: !(left === 0 && fixedSince) };
}

/** What's in one kid's bin right now, oldest first. */
export function binOf(items: BinItem[] | undefined, childId: string, ctx: BinCtx): BinStatus[] {
  return (items ?? [])
    .filter((b) => b.child_id === childId && !b.deleted_at)
    .sort((a, b) => (a.started_at < b.started_at ? -1 : 1))
    .map((b) => binStatus(b, ctx))
    .filter((s) => s.held);
}

/** Things that came back in the last while (12 hours): the kid's screen says so. */
export function binBackLately(items: BinItem[] | undefined, childId: string, ctx: BinCtx, withinMs = 12 * HOUR): BinItem[] {
  return (items ?? []).filter((b) => {
    if (b.child_id !== childId || b.deleted_at) return false;
    if (b.returned_at) return ctx.now - Date.parse(b.returned_at) < withinMs;
    // The rule says it's back and the row hasn't caught up yet.
    return !binStatus(b, ctx).held && ctx.now - Date.parse(b.ends_at) < withinMs;
  });
}

/** How much of a thing's time in the bin is still ahead, 0…1 (for the ring that drains). */
export function binLeftShare(item: BinItem, now: number): number {
  const from = Date.parse(item.started_at);
  const to = Date.parse(item.ends_at);
  return to > from ? Math.max(0, Math.min(1, (to - now) / (to - from))) : 0;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A time said the way a family says it: "at 6:00 PM", "tomorrow at 8:00 AM", "Friday at 4:00 PM". */
export function whenWords(at: number, now: number, tz: string): string {
  const time = formatTimeInTz(at, tz);
  const day = dayKeyInTz(at, tz);
  if (day === dayKeyInTz(now, tz)) return `at ${time}`;
  if (day === dayKeyInTz(now + DAY, tz)) return `tomorrow at ${time}`;
  if (at - now < 6 * DAY) return `${formatInTz(at, tz, { weekday: "long" })} at ${time}`;
  return `${formatInTz(at, tz, { month: "short", day: "numeric" })} at ${time}`;
}

/** How a thing comes back, for the kid: when, and the way to get it sooner. */
export function binWords(s: BinStatus, now: number, tz: string): { back: string; sooner: string | null } {
  return {
    back: `Back ${whenWords(s.backAt, now, tz)}`,
    sooner: s.early ? (s.left > 0 ? `Or sooner: ${s.left} to make right` : "Or sooner, when everything is made right") : null,
  };
}

/** The same in one line, for a grown-up's phone. */
export function binWordsShort(s: BinStatus, now: number, tz: string): string {
  return `back ${whenWords(s.backAt, now, tz)}${s.early ? (s.left > 0 ? `, or sooner once ${s.left === 1 ? "1 slip is" : `${s.left} slips are`} made right` : ", or sooner once everything is made right") : ""}`;
}

/** The two times the phone offers first: tonight and tomorrow morning (the family's clock). */
export function binSuggest(now: number, tz: string): { tonight: string | null; morning: string } {
  const min = minutesIntoDayInTz(now, tz);
  const today = dayKeyInTz(now, tz);
  return {
    // (Tonight only while it's still a real stretch away.)
    tonight: min < 18 * 60 ? `${today}T19:00` : min < 19 * 60 + 30 ? `${today}T20:30` : null,
    morning: `${addDays(today, 1)}T07:00`,
  };
}

// ── What a kid sees ──────────────────────────────────────────────────────────────────────────

export type KidSlips = {
  /** Anything of their own to show: a slip from the last few days, something in the bin or just back. */
  any: boolean;
  today: DayTally;
  /** Today's, newest first. */
  todays: Slip[];
  /** Still to make right, oldest first. */
  open: Slip[];
  bin: BinStatus[];
  back: BinItem[];
  week: WeekDay[];
  /** The family day slips began being counted (the family's earliest slip in view), or null.
   *  A day before it shows as not counted, never as a good day nobody earned. */
  since: string | null;
};

/** Everything one kid's screen needs, from the wall's snapshot. `slips` is the whole family's
 *  list (it decides whether the family is using slips at all). */
export function kidSlips(slips: Slip[] | undefined, bin: BinItem[] | undefined, childId: string, now: number, tz: string): KidSlips {
  const todayKey = dayKeyInTz(now, tz);
  const mine = slipsOf(slips, childId);
  const ctx: BinCtx = { slips: mine, now };
  const held = binOf(bin, childId, ctx);
  const back = binBackLately(bin, childId, ctx);
  const today = tallyDay(mine, childId, todayKey, tz);
  const open = openSlips(mine, childId, now);
  return {
    any: today.count > 0 || open.length > 0 || held.length > 0 || back.length > 0,
    today,
    todays: slipsOn(mine, childId, todayKey, tz),
    open,
    bin: held,
    back,
    week: lastDays(mine, childId, todayKey, tz, 7),
    since: (slips ?? []).filter(live).reduce<string | null>((first, s) => {
      const d = slipDay(s, tz);
      return first == null || d < first ? d : first;
    }, null),
  };
}

/** Today in plain words for the kid ("2 slips today" · "1 to make right."). */
export function todayWords(t: DayTally): { head: string; sub: string } {
  if (t.count === 0) return { head: "No slips today", sub: "Nothing to make right." };
  return { head: `${plural(t.count, "slip")} today`, sub: t.open > 0 ? `${t.open} to make right.` : "All made right." };
}

/** When a slip happened, said plainly: "4:12 PM", "yesterday, 4:12 PM", "Monday, 4:12 PM". */
export function slipWhen(s: Slip, now: number, tz: string): string {
  const at = Date.parse(s.happened_at);
  const time = formatTimeInTz(at, tz);
  const day = dayKeyInTz(at, tz);
  const today = dayKeyInTz(now, tz);
  if (day === today) return time;
  if (day === addDays(today, -1)) return `yesterday, ${time}`;
  if (day > addDays(today, -6)) return `${formatInTz(at, tz, { weekday: "long" })}, ${time}`;
  return `${formatInTz(at, tz, { month: "short", day: "numeric" })}, ${time}`;
}

// ── What a grown-up sees: two weeks of notes ─────────────────────────────────────────────────

export type DayPart = "morning" | "afternoon" | "evening" | "night";
export const PART_LABEL: Record<DayPart, string> = { morning: "Mornings", afternoon: "Afternoons", evening: "Evenings", night: "Nights" };

/** Morning 5–12, afternoon 12–5, evening 5–9, night the rest (the family's clock). */
export function dayPart(at: number, tz: string): DayPart {
  const m = minutesIntoDayInTz(at, tz);
  return m >= 300 && m < 720 ? "morning" : m >= 720 && m < 1020 ? "afternoon" : m >= 1020 && m < 1260 ? "evening" : "night";
}

export type SlipKindCount = { key: string; rule_id: string | null; label: string; emoji: string | null; fix: string | null; count: number; week: number; fixable: number; fixed: number };

export type SlipPatterns = {
  /** The last `days` family days, oldest first. */
  days: WeekDay[];
  total: number;
  thisWeek: number;
  lastWeek: number;
  /** The most common, most first. */
  top: SlipKindCount[];
  parts: { part: DayPart; count: number }[];
  /** Of the slips that had something to fix: how many were made right. */
  fixable: number;
  fixed: number;
  /** The usual time from slip to made right, in minutes (the middle one), or null. */
  usualFixMin: number | null;
  /** By level: small, a rule, serious. */
  levels: [number, number, number];
};

export function slipPatterns(slips: Slip[] | undefined, childId: string, now: number, tz: string, days = SLIP_WINDOW_DAYS): SlipPatterns {
  const todayKey = dayKeyInTz(now, tz);
  const from = addDays(todayKey, -(days - 1));
  const all = slipsOf(slips, childId);
  const mine = all.filter((s) => slipDay(s, tz) >= from && slipDay(s, tz) <= todayKey);
  const week = lastDays(all, childId, todayKey, tz, days);
  const weekAgo = addDays(todayKey, -6);
  const by = new Map<string, SlipKindCount>();
  const parts: Record<DayPart, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  const fixTimes: number[] = [];
  let fixable = 0;
  let fixed = 0;
  for (const s of mine) {
    const key = s.label.trim().toLowerCase();
    const row = by.get(key) ?? { key, rule_id: s.rule_id ?? null, label: s.label.trim(), emoji: s.emoji, fix: s.fix, count: 0, week: 0, fixable: 0, fixed: 0 };
    row.count++;
    if (slipDay(s, tz) >= weekAgo) row.week++;
    if (s.fix) {
      row.fixable++;
      fixable++;
      if (s.fixed_at) {
        row.fixed++;
        fixed++;
        const took = (Date.parse(s.fixed_at) - Date.parse(s.happened_at)) / 60_000;
        if (Number.isFinite(took) && took >= 0) fixTimes.push(took);
      }
    }
    by.set(key, row);
    parts[dayPart(Date.parse(s.happened_at), tz)]++;
  }
  fixTimes.sort((a, b) => a - b);
  return {
    days: week,
    total: mine.length,
    thisWeek: mine.filter((s) => slipDay(s, tz) >= weekAgo).length,
    lastWeek: mine.filter((s) => slipDay(s, tz) < weekAgo).length,
    top: [...by.values()].sort((a, b) => b.count - a.count || (a.label < b.label ? -1 : 1)),
    parts: (["morning", "afternoon", "evening", "night"] as DayPart[]).map((part) => ({ part, count: parts[part] })),
    fixable,
    fixed,
    usualFixMin: fixTimes.length ? Math.round(fixTimes[Math.floor((fixTimes.length - 1) / 2)]) : null,
    levels: [mine.filter((x) => slipLevel(x) === 1).length, mine.filter((x) => slipLevel(x) === 2).length, mine.filter((x) => slipLevel(x) === 3).length],
  };
}

/** A slip that keeps happening (three times or more in the last 7 days). For a kid who forgets,
 *  a cue where it happens does more than another slip: the phone offers to make it a routine step. */
export const SLIP_REPEAT = 3;
export function repeatSlips(p: SlipPatterns): SlipKindCount[] {
  return p.top.filter((t) => t.week >= SLIP_REPEAT);
}

/** "20 minutes", "2 hours", "1 day" — how long fixing usually takes. */
export function spanShort(min: number): string {
  if (min < 1) return "under a minute";
  if (min < 60) return plural(Math.round(min), "minute");
  if (min < 36 * 60) return plural(Math.round(min / 60), "hour");
  return plural(Math.round(min / 1440), "day");
}

/** The notes as plain words a grown-up can paste to a teacher or a doctor: counts and times,
 *  no judgments. They are a family's notes, and say so. */
export function slipSummaryText(kidName: string, p: SlipPatterns, bin: BinStatus[], now: number, tz: string, kept?: { good: number; of: number } | null): string {
  const first = p.days[0]?.key;
  const last = p.days[p.days.length - 1]?.key;
  const dayWords = (key: string) => formatInTz(Date.parse(`${key}T12:00:00Z`), "UTC", { month: "short", day: "numeric" });
  const lines: string[] = [];
  lines.push(`${kidName}: slips, ${first ? dayWords(first) : ""} to ${last ? dayWords(last) : ""}`);
  if (p.total === 0) {
    lines.push("No slips logged.");
  } else {
    lines.push(`${plural(p.total, "slip")} in ${p.days.length} days (${p.thisWeek} in the last 7 days, ${p.lastWeek} in the 7 before).`);
    if (p.levels[1] + p.levels[2] > 0) lines.push(`By level: ${p.levels[0]} small, ${p.levels[1]} a broken rule, ${p.levels[2]} serious.`);
    lines.push(`Most often: ${p.top.slice(0, 5).map((t) => `${t.label} (${t.count})`).join(", ")}.`);
    const parts = p.parts.filter((x) => x.count > 0).map((x) => `${PART_LABEL[x.part].toLowerCase()} ${x.count}`);
    if (parts.length) lines.push(`When: ${parts.join(", ")}.`);
    if (p.fixable > 0) lines.push(`Made right: ${p.fixed} of ${p.fixable}${p.usualFixMin != null ? `, usually within ${spanShort(p.usualFixMin)}` : ""}.`);
  }
  if (kept && kept.of > 0) lines.push(`Good days (the day's score at or over their own line): ${kept.good} of ${kept.of}.`);
  if (bin.length) lines.push(`In the bin now: ${bin.map((s) => `${s.item.name} (${binWordsShort(s, now, tz)})`).join(", ")}.`);
  lines.push("A family's own notes, kept in Harbor. Not a measurement or a diagnosis.");
  return lines.join("\n");
}

// ── What a grown-up can log ──────────────────────────────────────────────────────────────────

export type SlipChoice = {
  key: string;
  /** The family's own rule it names (null for one of Harbor's starters). */
  rule_id: string | null;
  label: string;
  emoji: string | null;
  fix: string;
  level: SlipLevel;
  /** Where one of Harbor's starters belongs (null for a family's own). */
  area: SlipArea | null;
  /** An ordinary house rule (not a named slip). */
  rule: boolean;
  /** One of the few this kid is working on. */
  focus: boolean;
};

/** The list a grown-up taps from, for one kid: what they're working on first, then the family's
 *  other named slips, then its house rules. A family with no named slips yet gets Harbor's
 *  starters (their words are saved with each slip, so nothing needs setting up first). */
export function slipChoices(rules: { id: string; kind: string; title: string; detail: string | null; emoji: string | null; level?: number | null; sort_order?: number | null }[] | undefined, focus: string[] = []): SlipChoice[] {
  const list = [...(rules ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const named = list.filter((r) => r.kind === "slip");
  const out: SlipChoice[] = [
    ...(named.length
      ? named.map((r) => ({ key: r.id, rule_id: r.id, label: r.title, emoji: r.emoji, fix: r.detail?.trim() || SLIP_FIX_DEFAULT, level: slipLevel(r), area: null, rule: false, focus: focus.includes(r.id) }))
      : SLIP_STARTERS.map((s) => ({ key: s.title, rule_id: null, label: s.title, emoji: s.emoji, fix: s.fix, level: s.level, area: s.area, rule: false, focus: false }))),
    ...list.filter((r) => r.kind === "rule").map((r) => ({ key: r.id, rule_id: r.id, label: r.title, emoji: r.emoji, fix: SLIP_FIX_DEFAULT, level: 2 as SlipLevel, area: null, rule: true, focus: false })),
  ];
  return out.sort((a, b) => Number(b.focus) - Number(a.focus));
}

// ── The starter slips ────────────────────────────────────────────────────────────────────────

/** The nine a family starts with when it asks for Harbor's list without choosing. */
export const SLIP_FIRST = ["Clothes left on the floor", "Plate left out", "Things not put away", "Shoes left out", "Toys left out", "Wet towel on the floor", "Lights left on", "Didn't listen the first time", "Unkind words"];

export type SlipArea = "tidy" | "time" | "listen" | "kind" | "school" | "honest" | "safe";
export const SLIP_AREAS: { key: SlipArea; name: string }[] = [
  { key: "tidy", name: "Picking up" },
  { key: "time", name: "Routines and time" },
  { key: "listen", name: "Listening" },
  { key: "kind", name: "Kindness" },
  { key: "school", name: "School and screens" },
  { key: "honest", name: "Honesty" },
  { key: "safe", name: "Safety" },
];

/** Harbor's own list: what happened, what makes it right, and its level. (Their words are in the
 *  voice library: lib/kiosk/coach.ts.) It covers a home's whole day on purpose, so a family can
 *  find theirs; a kid works on a few at a time, never the whole list. */
export const SLIP_STARTERS: { emoji: string; title: string; fix: string; level: SlipLevel; area: SlipArea }[] = [
  { emoji: "👕", title: "Clothes left on the floor", fix: "Put them in the hamper.", level: 1, area: "tidy" },
  { emoji: "🍽️", title: "Plate left out", fix: "Take it to the sink.", level: 1, area: "tidy" },
  { emoji: "🎒", title: "Things not put away", fix: "Put them where they go.", level: 1, area: "tidy" },
  { emoji: "👟", title: "Shoes left out", fix: "Put them where they go.", level: 1, area: "tidy" },
  { emoji: "🧸", title: "Toys left out", fix: "Put them back.", level: 1, area: "tidy" },
  { emoji: "🛁", title: "Wet towel on the floor", fix: "Hang it up.", level: 1, area: "tidy" },
  { emoji: "💡", title: "Lights left on", fix: "Turn them off.", level: 1, area: "tidy" },
  { emoji: "🛏️", title: "Bed not made", fix: "Make your bed.", level: 1, area: "tidy" },
  { emoji: "🧥", title: "Coat and bag dropped at the door", fix: "Hang them up.", level: 1, area: "tidy" },
  { emoji: "🚿", title: "Bathroom left a mess", fix: "Wipe it up, and hang the towel.", level: 1, area: "tidy" },
  { emoji: "🗑️", title: "Trash left out", fix: "Put it in the trash.", level: 1, area: "tidy" },
  { emoji: "🐢", title: "Played instead of doing it", fix: "Do it now, start to finish.", level: 1, area: "time" },
  { emoji: "⏰", title: "Not ready on time", fix: "Get ready now.", level: 1, area: "time" },
  { emoji: "🪥", title: "Skipped a step", fix: "Go back and do it.", level: 1, area: "time" },
  { emoji: "💧", title: "Water left running", fix: "Turn it off.", level: 1, area: "time" },
  { emoji: "🌙", title: "Out of bed after bedtime", fix: "Back to bed, and stay there.", level: 2, area: "time" },
  { emoji: "👂", title: "Didn't listen the first time", fix: "Do what was asked.", level: 2, area: "listen" },
  { emoji: "😤", title: "Talked back", fix: "Say it again, kindly.", level: 2, area: "listen" },
  { emoji: "🙅", title: "Argued about a no", fix: "Take the no, and say okay.", level: 2, area: "listen" },
  { emoji: "🔊", title: "Too loud inside", fix: "Use an inside voice.", level: 1, area: "listen" },
  { emoji: "🗣️", title: "Unkind words", fix: "Say sorry, and say it kindly.", level: 2, area: "kind" },
  { emoji: "😜", title: "Teasing", fix: "Say sorry, and stop.", level: 2, area: "kind" },
  { emoji: "🤝", title: "Wouldn't share or take turns", fix: "Give a turn.", level: 2, area: "kind" },
  { emoji: "📵", title: "Screen time past the limit", fix: "Hand it over now.", level: 2, area: "school" },
  { emoji: "📱", title: "On a screen without asking", fix: "Hand it over, and ask next time.", level: 2, area: "school" },
  { emoji: "📚", title: "Homework not done", fix: "Do it now.", level: 2, area: "school" },
  { emoji: "🤥", title: "Didn't tell the truth", fix: "Tell what really happened.", level: 3, area: "honest" },
  { emoji: "🍪", title: "Took something without asking", fix: "Give it back, and say sorry.", level: 3, area: "honest" },
  { emoji: "✋", title: "Hit or hurt someone", fix: "Check they're okay, and say sorry.", level: 3, area: "safe" },
  { emoji: "💥", title: "Broke something on purpose", fix: "Help fix it, or clean it up.", level: 3, area: "safe" },
  { emoji: "🚪", title: "Left without telling", fix: "Tell a grown-up where you were.", level: 3, area: "safe" },
];
/** Things a kid might have, for the phone's "Add a thing" (names + drawings). Never a need:
 *  not food, sleep, school things, a comfort item or anything medical. */
export const THING_STARTERS: { name: string; pic: string }[] = [
  { name: "Tablet", pic: "📱" },
  { name: "Game console", pic: "🎮" },
  { name: "TV", pic: "📺" },
  { name: "Phone", pic: "📱" },
  { name: "Computer", pic: "💻" },
  { name: "Headphones", pic: "🎧" },
  { name: "Bike", pic: "🚲" },
  { name: "Scooter", pic: "🛴" },
  { name: "Skateboard", pic: "🛹" },
  { name: "Ball", pic: "⚽" },
  { name: "Toys", pic: "🧸" },
  { name: "Art supplies", pic: "🎨" },
];
