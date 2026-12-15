// Slips, and the bin. ONE set of rules, read by the wall, the phone and the server (the pulse).
// Pure: it never reads a clock or the network; whoever calls passes `now` and the family's zone.
//
// A SLIP is a rule broken or a thing forgotten ("Plate left out"). A grown-up logs it; the kid
// sees it on their OWN screen with what makes it right, and says when it is. A slip is a
// record: logging one takes nothing away, and never a star.
//
// A GOOD DAY is a family day at or under the kid's goal ("3 slips or fewer"). It pays off the
// same evening (stars, a family's choice). A day past the goal earns nothing and costs nothing.
//
// THE BIN is where a kid's thing waits when a grown-up takes it away. It always has a clock:
// an exact time it comes back, and sooner when everything is made right if the grown-up chose
// that. Nothing is open-ended and nothing makes it longer.
//
// HOW SURE THE RESEARCH IS (checked 2026-12; say no more than this anywhere):
// · A few named daily goals with a reward for meeting them (the "daily report card") are well
//   supported for school behavior with rewards at home; a home-only version is less tested.
//   Goals are meant to be met on most days, so the phone suggests one from the kid's own numbers.
// · Mild, immediate consequences work in the short term alongside rewards, not instead of them.
//   So slips never take stars, praise has a button as easy as a slip, and the phone says when
//   slips outnumber it. No number of praises per correction is established; none is quoted.
// · Showing a kid a list of their mistakes is NOT tested. Shaming and public display are called
//   harmful, so slips are private to the kid's own screen unless a family switches the Today
//   board on, the screen shows what to do next rather than a ledger, and a slip nobody fixed
//   lapses after three days.
// · Taking a thing away: expert advice is brief, announced, with a known end ("the rest of the
//   day"); nobody has tested durations, and longer is not better. So: a short clock, always.
// · A kid who FORGETS does better with a cue where it happens than with a consequence. So a
//   slip that keeps happening offers to become a routine step.
// · None of this is a treatment, and the log is a family's notes, not a measurement.

import { dayKeyInTz, formatInTz, formatTimeInTz, minutesIntoDayInTz } from "@/lib/tz";

export type Slip = {
  id: string;
  child_id: string;
  rule_id?: string | null;
  /** What happened, in the words it had when it was logged. */
  label: string;
  emoji: string | null;
  /** What makes it right. (null on a row with nothing to fix: it just counts.) */
  fix: string | null;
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
/** A good day is this many slips or fewer, unless the family set its own number. */
export const SLIP_GOAL_DEFAULT = 3;
export const SLIP_GOAL_MOST = 6;
/** Stars for a good day, unless the family set its own number (0 = none). */
export const SLIP_STARS_DEFAULT = 2;
/** One more for a day with no slips at all. */
export const SLIP_CLEAR_BONUS = 1;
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

// ── Settings ─────────────────────────────────────────────────────────────────────────────────

export type SlipSettings = {
  /** A good day is this many slips or fewer. */
  goal: number;
  /** Stars for a good day (0 = none). */
  stars: number;
  things: Thing[];
  /** The few named slips this kid is working on (house_rules ids). */
  focus: string[];
};

/** children.settings → the slip settings, made safe. */
export function readSlipSettings(settings: unknown): SlipSettings {
  const s = (settings ?? {}) as Record<string, unknown>;
  const goal = Math.round(Number(s.slipGoal));
  const stars = Math.round(Number(s.slipStars));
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
  return {
    goal: s.slipGoal != null && Number.isFinite(goal) ? Math.max(0, Math.min(SLIP_GOAL_MOST, goal)) : SLIP_GOAL_DEFAULT,
    stars: s.slipStars != null && Number.isFinite(stars) ? Math.max(0, Math.min(10, stars)) : SLIP_STARS_DEFAULT,
    things,
    focus,
  };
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

/** A family is using slips while any kid has one from the last two weeks. Good days, and the
 *  stars for them, are for every kid in a family that is. */
export function slipsInUse(slips: Slip[] | undefined, now: number): boolean {
  return (slips ?? []).some((s) => live(s) && now - Date.parse(s.happened_at) < SLIP_WINDOW_DAYS * DAY);
}

export type DayState = "clear" | "good" | "over";

export type DayTally = {
  key: string;
  count: number;
  /** Of those: made right, and still to make right. */
  fixed: number;
  open: number;
  /** clear: none · good: at or under the goal · over: past it. */
  state: DayState;
  /** How many more would still be a good day (0 = right on the line). */
  spare: number;
};

export function dayState(count: number, goal: number): DayState {
  return count <= 0 ? "clear" : count <= goal ? "good" : "over";
}

/** One kid's day, counted. Every slip of the day counts, made right or not: fixing one is how
 *  it gets put right, not how it gets erased. */
export function tallyDay(slips: Slip[] | undefined, childId: string, dayKey: string, tz: string, goal: number): DayTally {
  const day = slipsOn(slips, childId, dayKey, tz);
  const count = day.length;
  return {
    key: dayKey,
    count,
    fixed: day.filter((s) => !!s.fixed_at).length,
    open: day.filter((s) => !!s.fix && !s.fixed_at).length,
    state: dayState(count, goal),
    spare: Math.max(0, goal - count),
  };
}

/** A good day: at or under the goal (a day with none is a good day too). */
export const isGoodDay = (t: DayTally): boolean => t.state !== "over";

export type WeekDay = DayTally & {
  today: boolean;
  /** "M", "T"… */
  letter: string;
};

/** The last `n` family days, oldest first, today last. */
export function lastDays(slips: Slip[] | undefined, childId: string, todayKey: string, tz: string, goal: number, n = 7): WeekDay[] {
  const mine = slipsOf(slips, childId);
  const out: WeekDay[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = addDays(todayKey, -i);
    out.push({
      ...tallyDay(mine, childId, key, tz, goal),
      today: i === 0,
      letter: formatInTz(Date.parse(`${key}T12:00:00Z`), "UTC", { weekday: "narrow" }),
    });
  }
  return out;
}

// ── The good day's stars ─────────────────────────────────────────────────────────────────────

const hm = (v: unknown): number | null => {
  if (typeof v !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(v);
  if (!m) return null;
  const n = Number(m[1]) * 60 + Number(m[2]);
  return n >= 0 && n < 1440 ? n : null;
};

/** The minute of the family's day a good day pays off: half an hour before the kid's bedtime
 *  (never before 5 PM or after 9 PM), or 7 PM when no bedtime is set. The same evening, so the
 *  kid sees it before bed. */
export function goodDayMinute(childSettings: unknown): number {
  const bed = hm(((childSettings ?? {}) as Record<string, unknown>).bedtime);
  if (bed == null) return 19 * 60;
  return Math.max(17 * 60, Math.min(21 * 60, bed - 30));
}

export type GoodDay = {
  /** The day is good so far (at or under the goal). */
  good: boolean;
  /** Its time has come: the stars are given (or would be, were there any). */
  landed: boolean;
  /** What a good day gives this kid today (the bonus for none included). 0 = no stars set. */
  stars: number;
  /** The minute of the day it lands. */
  at: number;
};

/** Where today's good day stands for one kid. A slip logged after it landed takes nothing back. */
export function goodDayOf(tally: DayTally, childSettings: unknown, nowMin: number, inUse: boolean): GoodDay {
  const set = readSlipSettings(childSettings);
  const at = goodDayMinute(childSettings);
  const good = isGoodDay(tally);
  const stars = set.stars > 0 ? set.stars + (tally.count === 0 ? SLIP_CLEAR_BONUS : 0) : 0;
  return { good, landed: inUse && good && nowMin >= at, stars: good ? stars : 0, at };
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
  goal: number;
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
  goodDay: GoodDay;
};

/** Everything one kid's screen needs, from the wall's snapshot. `slips` is the whole family's
 *  list (it decides whether the family is using slips at all). */
export function kidSlips(slips: Slip[] | undefined, bin: BinItem[] | undefined, childId: string, childSettings: unknown, now: number, tz: string): KidSlips {
  const { goal } = readSlipSettings(childSettings);
  const todayKey = dayKeyInTz(now, tz);
  const mine = slipsOf(slips, childId);
  const ctx: BinCtx = { slips: mine, now };
  const held = binOf(bin, childId, ctx);
  const back = binBackLately(bin, childId, ctx);
  const today = tallyDay(mine, childId, todayKey, tz, goal);
  const open = openSlips(mine, childId, now);
  return {
    any: today.count > 0 || open.length > 0 || held.length > 0 || back.length > 0,
    goal,
    today,
    todays: slipsOn(mine, childId, todayKey, tz),
    open,
    bin: held,
    back,
    week: lastDays(mine, childId, todayKey, tz, goal, 7),
    since: (slips ?? []).filter(live).reduce<string | null>((first, s) => {
      const d = slipDay(s, tz);
      return first == null || d < first ? d : first;
    }, null),
    goodDay: goodDayOf(today, childSettings, minutesIntoDayInTz(now, tz), slipsInUse(slips, now)),
  };
}

/** Today in plain words for the kid ("1 slip today" · "2 more is still a good day."). */
export function todayWords(t: DayTally, goal: number): { head: string; sub: string } {
  if (t.count === 0) return { head: "No slips today", sub: goal > 0 ? `${goal} or fewer makes a good day.` : "A day with none is a good day." };
  const head = `${plural(t.count, "slip")} today`;
  if (t.state === "over") return { head, sub: "Past the good-day line. Tomorrow starts fresh." };
  if (t.spare === 0) return { head, sub: "Right on the good-day line." };
  return { head, sub: `${t.spare} more is still a good day.` };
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
  /** Whole days counted (from the kid's first slip in view up to yesterday), and the good ones. */
  countedDays: number;
  goodDays: number;
};

export function slipPatterns(slips: Slip[] | undefined, childId: string, now: number, tz: string, goal: number, days = SLIP_WINDOW_DAYS): SlipPatterns {
  const todayKey = dayKeyInTz(now, tz);
  const from = addDays(todayKey, -(days - 1));
  const all = slipsOf(slips, childId);
  const mine = all.filter((s) => slipDay(s, tz) >= from && slipDay(s, tz) <= todayKey);
  const week = lastDays(all, childId, todayKey, tz, goal, days);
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
  const first = mine.length ? slipDay(mine[mine.length - 1], tz) : null;
  const counted = first ? week.filter((d) => !d.today && d.key >= first) : [];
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
    countedDays: counted.length,
    goodDays: counted.filter(isGoodDay).length,
  };
}

/** A slip that keeps happening (three times or more in the last 7 days). For a kid who forgets,
 *  a cue where it happens does more than another slip: the phone offers to make it a routine step. */
export const SLIP_REPEAT = 3;
export function repeatSlips(p: SlipPatterns): SlipKindCount[] {
  return p.top.filter((t) => t.week >= SLIP_REPEAT);
}

export type GoalHint = { goal: number; met: number; of: number; why: "ease" | "fit" };

/** A goal from the kid's own numbers: the smallest one they'd have met on about three days in
 *  four. Goals are meant to be met on most days; one that's missed most days teaches nothing.
 *  Needs five whole days to say anything, and only speaks up when it differs from the goal now. */
export function suggestGoal(p: SlipPatterns, goalNow: number): GoalHint | null {
  const first = p.days.find((d) => d.count > 0)?.key;
  const counted = first ? p.days.filter((d) => !d.today && d.key >= first) : [];
  if (counted.length < 5) return null;
  const metAt = (g: number) => counted.filter((d) => d.count <= g).length;
  let fit = SLIP_GOAL_MOST;
  for (let g = 0; g <= SLIP_GOAL_MOST; g++) {
    if (metAt(g) / counted.length >= 0.75) {
      fit = g;
      break;
    }
  }
  if (fit === goalNow) return null;
  const metNow = metAt(goalNow);
  // Missed most days: ease it. Met with room every day: it could come down, said only as a fit.
  if (fit > goalNow && metNow / counted.length < 0.6) return { goal: fit, met: metAt(fit), of: counted.length, why: "ease" };
  if (fit < goalNow && counted.length >= 7) return { goal: fit, met: metAt(fit), of: counted.length, why: "fit" };
  return null;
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
export function slipSummaryText(kidName: string, p: SlipPatterns, bin: BinStatus[], now: number, tz: string): string {
  const first = p.days[0]?.key;
  const last = p.days[p.days.length - 1]?.key;
  const dayWords = (key: string) => formatInTz(Date.parse(`${key}T12:00:00Z`), "UTC", { month: "short", day: "numeric" });
  const lines: string[] = [];
  lines.push(`${kidName}: slips, ${first ? dayWords(first) : ""} to ${last ? dayWords(last) : ""}`);
  if (p.total === 0) {
    lines.push("No slips logged.");
  } else {
    lines.push(`${plural(p.total, "slip")} in ${p.days.length} days (${p.thisWeek} in the last 7 days, ${p.lastWeek} in the 7 before).`);
    if (p.countedDays > 0) lines.push(`Good days: ${p.goodDays} of ${p.countedDays}.`);
    lines.push(`Most often: ${p.top.slice(0, 5).map((t) => `${t.label} (${t.count})`).join(", ")}.`);
    const parts = p.parts.filter((x) => x.count > 0).map((x) => `${PART_LABEL[x.part].toLowerCase()} ${x.count}`);
    if (parts.length) lines.push(`When: ${parts.join(", ")}.`);
    if (p.fixable > 0) lines.push(`Made right: ${p.fixed} of ${p.fixable}${p.usualFixMin != null ? `, usually within ${spanShort(p.usualFixMin)}` : ""}.`);
  }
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
  /** An ordinary house rule (not a named slip). */
  rule: boolean;
  /** One of the few this kid is working on. */
  focus: boolean;
};

/** The list a grown-up taps from, for one kid: what they're working on first, then the family's
 *  other named slips, then its house rules. A family with no named slips yet gets Harbor's
 *  starters (their words are saved with each slip, so nothing needs setting up first). */
export function slipChoices(rules: { id: string; kind: string; title: string; detail: string | null; emoji: string | null; sort_order?: number | null }[] | undefined, focus: string[] = []): SlipChoice[] {
  const list = [...(rules ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const named = list.filter((r) => r.kind === "slip");
  const out: SlipChoice[] = [
    ...(named.length
      ? named.map((r) => ({ key: r.id, rule_id: r.id, label: r.title, emoji: r.emoji, fix: r.detail?.trim() || SLIP_FIX_DEFAULT, rule: false, focus: focus.includes(r.id) }))
      : SLIP_STARTERS.map((s) => ({ key: s.title, rule_id: null, label: s.title, emoji: s.emoji, fix: s.fix, rule: false, focus: false }))),
    ...list.filter((r) => r.kind === "rule").map((r) => ({ key: r.id, rule_id: r.id, label: r.title, emoji: r.emoji, fix: SLIP_FIX_DEFAULT, rule: true, focus: false })),
  ];
  return out.sort((a, b) => Number(b.focus) - Number(a.focus));
}

// ── The starter slips ────────────────────────────────────────────────────────────────────────

/** A family's first named slips: what happened, and what makes it right. (Their words are in
 *  the voice library: lib/kiosk/coach.ts.) Few on purpose: pick the two to four that matter. */
export const SLIP_STARTERS: { emoji: string; title: string; fix: string }[] = [
  { emoji: "👕", title: "Clothes left on the floor", fix: "Put them in the hamper." },
  { emoji: "🍽️", title: "Plate left out", fix: "Take it to the sink." },
  { emoji: "🎒", title: "Things not put away", fix: "Put them where they go." },
  { emoji: "👟", title: "Shoes left out", fix: "Put them where they go." },
  { emoji: "🧸", title: "Toys left out", fix: "Put them back." },
  { emoji: "🛁", title: "Wet towel on the floor", fix: "Hang it up." },
  { emoji: "💡", title: "Lights left on", fix: "Turn them off." },
  { emoji: "👂", title: "Didn't listen the first time", fix: "Do what was asked." },
  { emoji: "🗣️", title: "Unkind words", fix: "Say sorry, and say it kindly." },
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
