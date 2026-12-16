// A kid's day as a score. ONE rule, read by the wall, the phone and the server (the pulse).
// Pure: it never reads a clock or the network; whoever calls passes `now` and the family's zone.
//
// THE SCORE is earned, never taken away. It has two halves a kid can see on their own:
// · DOING  — of the routine steps and chores that have come due today, how many are done.
//   A step counts once it's done, or once its routine's time has passed without it. A routine
//   that's still open holds nothing against anyone, and catching up later counts in full.
// · HOW IT WENT — the day in three parts (morning, afternoon, evening). A part that goes by with
//   no slip earns its whole point. A slip takes some of ITS part (a third for a small one, half
//   for a broken rule, all of it for a serious one) and making it right gives half of that back.
//   The next part starts clean whatever came before: a bad morning doesn't sink the day.
// Together: 60% doing, 40% how it went. Before anything has come due there is no score yet.
//
// A GOOD DAY is a score at or over the kid's OWN line, which comes from their own last two
// weeks unless a grown-up sets it. A great day is halfway from the line to 100. Under the line
// there is no name for the day and nothing is lost: the stars for a good day just aren't given.
//
// HOW SURE THE RESEARCH IS (checked 2026-12; say no more than this anywhere):
// · A daily card of a few goals, scored at home with a reward for meeting it, is well supported
//   (the "daily report card"). Its goals are set from the kid's own baseline and eased when they
//   keep missing — which is what the line does.
// · A single percentage for a kid's day is NOT tested. A score that only ever falls measures how
//   much a grown-up logs, so this one is earned in clean parts of the day, and both halves stay
//   visible so the number never hides what to work on. There are no letters and no failing mark.
//   A family can hide the number from kids and keep the ring and the named day.
// · School research finds grades can lower interest compared with comments. That is schoolwork,
//   not home life, but it is why the screen leads with what to do next, not with the number.
// · The 60/40 split, the three parts and what a slip takes are Harbor's own choices, not findings.
// · None of this measures a child. It is a family's own tally.

import { minutesIntoDayInTz } from "@/lib/tz";

// ── What came due ────────────────────────────────────────────────────────────────────────────

/** One of a kid's routines today, as every surface already knows it. `earlier` = its time has
 *  passed; `anytime` = it has no time of day. */
export type DayRow = { state: "now" | "later" | "earlier" | "done" | "anytime"; done: number; total: number };

/** What's done, and what came due and wasn't. `closing` = the evening check has come (things
 *  with no time of day come due then). */
export function countDay(routines: DayRow[], chores: { done: boolean }[], closing: boolean): { done: number; missed: number } {
  let done = 0;
  let missed = 0;
  for (const r of routines) {
    const d = Math.max(0, Math.min(r.total, r.done));
    done += d;
    if (r.state === "earlier" || (closing && r.state === "anytime")) missed += r.total - d;
  }
  for (const c of chores) {
    if (c.done) done++;
    else if (closing) missed++;
  }
  return { done, missed };
}

// ── The day in parts ─────────────────────────────────────────────────────────────────────────

export const DAY_PARTS = [
  { key: "morning", label: "Morning", from: 0, to: 12 * 60 },
  { key: "afternoon", label: "Afternoon", from: 12 * 60, to: 17 * 60 },
  { key: "evening", label: "Evening", from: 17 * 60, to: 24 * 60 },
] as const;
export type PartKey = (typeof DAY_PARTS)[number]["key"];

/** What one slip takes from its part of the day, by level (1 small · 2 a rule · 3 serious). */
export const SLIP_TAKES: Record<1 | 2 | 3, number> = { 1: 1 / 3, 2: 1 / 2, 3: 1 };
/** Making it right gives this share of that back. */
export const FIX_GIVES_BACK = 0.5;
/** The halves: doing, and how it went. */
export const DOING_SHARE = 0.6;

export type GradeSlip = { happened_at: string; fixed_at: string | null; fix?: string | null; level?: number | null };

export type PartScore = {
  key: PartKey;
  label: string;
  /** over: it's behind us · now: we're in it · ahead: not yet. */
  when: "over" | "now" | "ahead";
  /** It counts in the score (it's over, it has a slip, or the day is closing). */
  counted: boolean;
  /** What it earned, 0…1. */
  credit: number;
  slips: number;
  /** Of those, still to make right. */
  open: number;
};

export type Grade = {
  /** 0…100, or null while nothing has come due. */
  pct: number | null;
  doing: number | null;
  behavior: number | null;
  done: number;
  /** Done + came due and wasn't. */
  due: number;
  /** Points earned over the parts counted (2.5 of 3). */
  clean: number;
  parts: number;
  slips: number;
  fixed: number;
  /** A serious slip today: none, made right, or still open. */
  serious: "none" | "fixed" | "open";
  partList: PartScore[];
};

const lvl = (s: GradeSlip): 1 | 2 | 3 => (s.level === 3 ? 3 : s.level === 2 ? 2 : 1);
const round1 = (n: number) => Math.round(n * 10) / 10;

/** One kid's day, scored. `slips` are that kid's slips of this family day; `behavior` = the
 *  family is using slips (otherwise the score is doing alone). */
export function gradeDay(input: { done: number; missed: number; slips: GradeSlip[]; nowMin: number; closing: boolean; tz: string; behavior: boolean }): Grade {
  const { done, missed, slips, nowMin, closing, tz } = input;
  const due = done + missed;
  const doingRaw = due > 0 ? (100 * done) / due : null;

  const partList: PartScore[] = DAY_PARTS.map((p) => {
    const mine = slips.filter((s) => {
      const m = minutesIntoDayInTz(Date.parse(s.happened_at), tz);
      return m >= p.from && m < p.to;
    });
    const taken = mine.reduce((sum, s) => sum + SLIP_TAKES[lvl(s)] * (s.fixed_at ? 1 - FIX_GIVES_BACK : 1), 0);
    const when: PartScore["when"] = nowMin >= p.to ? "over" : nowMin >= p.from ? "now" : "ahead";
    return {
      key: p.key,
      label: p.label,
      when,
      counted: input.behavior && (when === "over" || mine.length > 0 || (closing && when === "now")),
      credit: Math.max(0, Math.min(1, 1 - taken)),
      slips: mine.length,
      open: mine.filter((s) => !!s.fix && !s.fixed_at).length,
    };
  });
  const counted = partList.filter((p) => p.counted);
  const clean = counted.reduce((sum, p) => sum + p.credit, 0);
  const behaviorRaw = counted.length ? (100 * clean) / counted.length : null;

  const pct = doingRaw != null && behaviorRaw != null ? DOING_SHARE * doingRaw + (1 - DOING_SHARE) * behaviorRaw : (doingRaw ?? behaviorRaw);
  const serious = slips.filter((s) => lvl(s) === 3);
  return {
    pct: pct == null ? null : Math.round(pct),
    doing: doingRaw == null ? null : Math.round(doingRaw),
    behavior: behaviorRaw == null ? null : Math.round(behaviorRaw),
    done,
    due,
    clean: round1(clean),
    parts: counted.length,
    slips: slips.length,
    fixed: slips.filter((s) => !!s.fixed_at).length,
    serious: serious.length === 0 ? "none" : serious.some((s) => !s.fixed_at) ? "open" : "fixed",
    partList,
  };
}

// ── The line, and the day's name ─────────────────────────────────────────────────────────────

export const LINE_DEFAULT = 70;
export const LINE_MIN = 50;
export const LINE_MAX = 90;
/** How far under the line still reads as "close". */
export const CLOSE_WITHIN = 10;

export type DayLevel = "great" | "good" | "close";
export const LEVEL_NAME: Record<DayLevel, string> = { great: "A great day", good: "A good day", close: "Close" };

/** A day as it was kept (day_grades). */
export type DayGradeRow = {
  child_id: string;
  day: string;
  pct: number;
  doing: number | null;
  behavior: number | null;
  done: number;
  due: number;
  clean: number;
  parts: number;
  slips: number;
  fixed: number;
  line: number;
  level: DayLevel | null;
  stars: number;
  final: boolean;
};

const round5 = (n: number) => Math.round(n / 5) * 5;
const clampLine = (n: number) => Math.max(LINE_MIN, Math.min(LINE_MAX, n));

/** A great day starts halfway from the line to 100. */
export const greatLine = (line: number): number => Math.min(100, line + Math.round((100 - line) / 2));

/** The line a grown-up set for this kid (children.settings.scoreLine), or null. */
export function setLine(childSettings: unknown): number | null {
  const v = Number(((childSettings ?? {}) as Record<string, unknown>).scoreLine);
  return Number.isFinite(v) && v > 0 ? clampLine(round5(v)) : null;
}

/** The kid's good-day line today: the one a grown-up set, else one from their own days — a
 *  little under their usual score over the last two weeks, so it's met on most days. It needs
 *  five kept days to say anything; until then it's 70. */
export function lineFor(childSettings: unknown, history: DayGradeRow[] | undefined, childId: string, todayKey: string): number {
  const own = setLine(childSettings);
  if (own != null) return own;
  const days = (history ?? []).filter((d) => d.child_id === childId && d.day < todayKey).slice(-14);
  if (days.length < 5) return LINE_DEFAULT;
  const usual = days.reduce((sum, d) => sum + d.pct, 0) / days.length;
  return clampLine(round5(usual - 5));
}

/** What the day is called. A serious slip left open is never a good day; one made right is
 *  never a great one. */
export function levelOf(g: Pick<Grade, "pct" | "serious">, line: number): DayLevel | null {
  if (g.pct == null) return null;
  let level: DayLevel | null = g.pct >= greatLine(line) ? "great" : g.pct >= line ? "good" : g.pct >= line - CLOSE_WITHIN ? "close" : null;
  if (g.serious === "open" && (level === "great" || level === "good")) level = "close";
  if (g.serious === "fixed" && level === "great") level = "good";
  return level;
}

export type LineHint = { to: number; why: "up" | "ease"; met: number; of: number };

/** Should a line a grown-up set move? Up a step once it's met on four days in five; down to fit
 *  when it's missed more often than met. Needs a week of kept days, and never jumps. */
export function lineHint(history: DayGradeRow[] | undefined, childId: string, todayKey: string, line: number): LineHint | null {
  const days = (history ?? []).filter((d) => d.child_id === childId && d.day < todayKey).slice(-14);
  if (days.length < 7) return null;
  const met = days.filter((d) => d.pct >= line).length;
  if (met / days.length >= 0.8 && line < LINE_MAX) return { to: line + 5, why: "up", met, of: days.length };
  if (met / days.length < 0.5) {
    const usual = days.reduce((sum, d) => sum + d.pct, 0) / days.length;
    const to = clampLine(Math.max(line - 10, round5(usual - 5)));
    if (to < line) return { to, why: "ease", met, of: days.length };
  }
  return null;
}

// ── The family's choices ─────────────────────────────────────────────────────────────────────

export const GOOD_STARS_DEFAULT = 2;
export const GREAT_STARS_DEFAULT = 3;
export const SCORE_STARS_MOST = 50;

export type ScoreSettings = {
  /** A grown-up's switch, or null when nobody has touched it (then: on while slips are in use). */
  on: boolean | null;
  /** Stars for a good day, and for a great one (0 = none). */
  good: number;
  great: number;
  /** Kids see the number (off: the ring and the day's name only). */
  number: boolean;
};

const star = (v: unknown, fallback: number) => {
  const n = Math.round(Number(v));
  return v != null && Number.isFinite(n) ? Math.max(0, Math.min(SCORE_STARS_MOST, n)) : fallback;
};

/** households.settings.score, made safe. */
export function readScore(householdSettings: unknown): ScoreSettings {
  const s = (((householdSettings ?? {}) as Record<string, unknown>).score ?? {}) as Record<string, unknown>;
  const good = star(s.good, GOOD_STARS_DEFAULT);
  return {
    on: typeof s.on === "boolean" ? s.on : null,
    good,
    great: Math.max(good, star(s.great, Math.max(good, GREAT_STARS_DEFAULT))),
    number: s.number !== false,
  };
}

/** Is each kid's day scored in this family? A grown-up's switch decides; untouched, it's on
 *  while the family is using slips. */
export const scoreOn = (set: ScoreSettings, slipsInUse: boolean): boolean => (set.on == null ? slipsInUse : set.on);

/** The stars a day's level gives. */
export const starsFor = (level: DayLevel | null, set: ScoreSettings): number => (level === "great" ? set.great : level === "good" ? set.good : 0);

// ── What a kid sees ──────────────────────────────────────────────────────────────────────────

export type KidScore = {
  grade: Grade;
  line: number;
  great: number;
  level: DayLevel | null;
  /** Points still to go to a good day (0 = there). */
  toGo: number;
  /** The stars today's level would give at the evening check. */
  stars: number;
  /** The check has come and gone: the day's stars are decided. */
  landed: boolean;
};

export function kidScore(grade: Grade, line: number, set: ScoreSettings, landed: boolean): KidScore {
  const level = levelOf(grade, line);
  return { grade, line, great: greatLine(line), level, toGo: grade.pct == null ? line : Math.max(0, line - grade.pct), stars: starsFor(level, set), landed };
}

/** Once the evening check has kept today (day_grades), the stars are what was really given
 *  then, whatever the number has done since: a slip logged later takes nothing back, and a late
 *  catch-up earns nothing more. */
export function settled(s: KidScore, keptToday: Pick<DayGradeRow, "stars"> | null | undefined): KidScore {
  return keptToday ? { ...s, landed: true, stars: keptToday.stars } : s;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The score in a kid's words: a headline, and the one thing to know next. */
export function scoreWords(s: KidScore): { head: string; sub: string } {
  const g = s.grade;
  if (g.pct == null) return { head: "No score yet", sub: "It starts with your first step." };
  const head = s.level ? LEVEL_NAME[s.level] : "Keep going";
  if (g.serious === "open") return { head, sub: "Make the serious one right. Then it can be a good day." };
  if (s.level === "great") return { head, sub: s.landed ? "You went well past your line today." : "Well past your line. Keep it there." };
  if (s.level === "good") return { head, sub: s.landed ? "You made your line today." : `Over your line. ${greatLine(s.line) - g.pct} more makes it a great day.` };
  if (s.landed) return { head, sub: "Tomorrow starts fresh." };
  return { head, sub: `${plural(s.toGo, "point")} to a good day.` };
}

/** The two halves, as counts a kid can act on. */
export function scoreParts(g: Grade): { doing: string | null; went: string | null } {
  return {
    doing: g.due > 0 ? `${g.done} of ${g.due} done` : null,
    went: g.parts > 0 ? (g.slips === 0 ? (g.parts === 1 ? "A clean start" : `${g.parts} clean parts of the day`) : `${trim(g.clean)} of ${g.parts} for how it went`) : null,
  };
}
const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** A day kept as a row (what the pulse writes). */
export function gradeRow(childId: string, day: string, s: KidScore, stars: number, final: boolean): DayGradeRow | null {
  const g = s.grade;
  if (g.pct == null) return null;
  return { child_id: childId, day, pct: g.pct, doing: g.doing, behavior: g.behavior, done: g.done, due: g.due, clean: g.clean, parts: g.parts, slips: g.slips, fixed: g.fixed, line: s.line, level: s.level, stars, final };
}

export type ScoreDay = { key: string; letter: string; today: boolean; pct: number | null; level: DayLevel | null; line: number };

/** The last `n` family days for the week's bars: kept days, and today as it stands. */
export function scoreWeek(history: DayGradeRow[] | undefined, childId: string, todayKey: string, today: KidScore | null, letterOf: (dayKey: string) => string, addDays: (dayKey: string, n: number) => string, n = 7): ScoreDay[] {
  const by = new Map((history ?? []).filter((d) => d.child_id === childId).map((d) => [d.day, d]));
  const out: ScoreDay[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = addDays(todayKey, -i);
    const row = by.get(key);
    if (i === 0 && today) out.push({ key, letter: letterOf(key), today: true, pct: today.grade.pct, level: today.level, line: today.line });
    else out.push({ key, letter: letterOf(key), today: i === 0, pct: row ? row.pct : null, level: row ? row.level : null, line: row ? row.line : LINE_DEFAULT });
  }
  return out;
}
