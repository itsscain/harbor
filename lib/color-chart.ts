// A kid's school color chart, kept at home. Pure: whoever calls passes today's family day.
//
// Many classrooms send a color home each day (green, yellow, red…). A grown-up records it in one
// tap; the kid sees their week of colors on the wall; a family can give stars at home for a good
// color. The chart is the kid's own setting (children.settings.colorChart): which colors their
// school uses, what the school calls each, and what each gives at home. The colors themselves
// are Harbor's seven (lib/signal-colors.ts), so a yellow day and a yellow slip are one yellow.
//
// HOW SURE THE RESEARCH IS (checked 2026-12; say no more than this anywhere):
// · A report sent home from school each day, with a reward AT HOME for a good one, is the "daily
//   report card": the best-supported thing in this whole area. That is what this is for, so a
//   color can give stars and never takes any.
// · The classroom chart itself (clips moved up and down in front of the class) is not tested,
//   and its public side is what teachers and researchers criticize. Harbor only keeps the color
//   the school already gave. It adds no consequence for a hard color: that is the school's day,
//   and it is over.
// · None of this measures a child. It is what the school sent home.

import { SIGNAL, SIGNAL_KEYS, type SignalKey } from "@/lib/signal-colors";

/** Harbor's seven, best first, with what a classroom chart usually calls each. */
export const CHART_PALETTE: { key: SignalKey; label: string; name: string }[] = [
  { key: "pink", label: "Pink", name: "Outstanding" },
  { key: "purple", label: "Purple", name: "Great job" },
  { key: "blue", label: "Blue", name: "Good day" },
  { key: "green", label: "Green", name: "Ready to learn" },
  { key: "yellow", label: "Yellow", name: "Think about it" },
  { key: "orange", label: "Orange", name: "Teacher's choice" },
  { key: "red", label: "Red", name: "Parent contact" },
];
const LABEL = new Map(CHART_PALETTE.map((c) => [c.key, c.label]));
export const colorLabel = (key: string): string => LABEL.get(key as SignalKey) ?? key;
export const isChartKey = (v: unknown): v is SignalKey => typeof v === "string" && (SIGNAL_KEYS as string[]).includes(v);
export const colorHex = (key: string | null | undefined): string | null => (isChartKey(key) ? SIGNAL[key] : null);

export const CHART_STARS_MOST = 10;

/** One color of a kid's chart: what the school calls it, and the stars it gives at home. */
export type ChartColor = { key: SignalKey; name: string; stars: number };

export type ColorChart = {
  on: boolean;
  /** The colors this kid's school uses, best first. */
  colors: ChartColor[];
  /** Their week shows under their card on the wall's Today (their own screen always has it). */
  board: boolean;
};

/** A family is using color charts once a grown-up has switched one on for any kid. From then on
 *  EVERY kid has a week of colors by default (so the whole family reads the same way on Today),
 *  until it's switched off for one who doesn't need it. */
export function familyUsesColors(children: { settings?: unknown }[] | undefined): boolean {
  return (children ?? []).some((c) => ((((c.settings ?? {}) as Record<string, unknown>).colorChart ?? {}) as Record<string, unknown>).on === true);
}

/** children.settings → the chart, made safe. A chart nobody has set up yet has all seven colors
 *  with their usual names, and gives no stars. `familyUses`: the family keeps charts
 *  (familyUsesColors), so a kid nobody has decided about has one too. */
export function readChart(childSettings: unknown, familyUses = false): ColorChart {
  const c = (((childSettings ?? {}) as Record<string, unknown>).colorChart ?? {}) as Record<string, unknown>;
  const byKey = new Map<SignalKey, ChartColor>();
  if (Array.isArray(c.colors)) {
    for (const raw of c.colors as unknown[]) {
      const v = (raw ?? {}) as Record<string, unknown>;
      if (!isChartKey(v.key) || byKey.has(v.key)) continue;
      const name = typeof v.name === "string" ? v.name.trim().slice(0, 24) : "";
      const stars = Math.round(Number(v.stars));
      byKey.set(v.key, { key: v.key, name: name || CHART_PALETTE.find((p) => p.key === v.key)!.name, stars: Number.isFinite(stars) ? Math.max(0, Math.min(CHART_STARS_MOST, stars)) : 0 });
    }
  }
  const colors = byKey.size ? CHART_PALETTE.filter((p) => byKey.has(p.key)).map((p) => byKey.get(p.key)!) : CHART_PALETTE.map((p) => ({ key: p.key, name: p.name, stars: 0 }));
  return { on: c.on === true || (c.on !== false && familyUses), colors, board: c.board !== false };
}

/** What's stored. */
export function chartJson(chart: ColorChart): Record<string, unknown> {
  return { on: chart.on, board: chart.board, colors: chart.colors.map((c) => ({ key: c.key, name: c.name, stars: c.stars })) };
}

/** The stars a color gives at home in this kid's chart (0 when it gives none, or isn't theirs). */
export const colorStars = (chart: ColorChart, key: string | null | undefined): number => chart.colors.find((c) => c.key === key)?.stars ?? 0;
/** What the school calls it ("Ready to learn"), else the color's own name. */
export const colorName = (chart: ColorChart, key: string | null | undefined): string | null => (key ? (chart.colors.find((c) => c.key === key)?.name ?? colorLabel(key)) : null);

// ── The week ─────────────────────────────────────────────────────────────────────────────────

/** A day as it was recorded (day_colors). */
export type DayColor = { child_id: string; day: string; color: string };

const addDays = (dayKey: string, n: number): string => {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + n)).toISOString().slice(0, 10);
};
/** 0 Sunday … 6 Saturday. */
const weekday = (dayKey: string): number => new Date(`${dayKey}T12:00:00Z`).getUTCDay();
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const NAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type ChartDay = {
  key: string;
  /** "M", "T"… and the day's whole name. */
  letter: string;
  name: string;
  today: boolean;
  /** Still to come this week. */
  ahead: boolean;
  color: SignalKey | null;
};

/** The school week a kid looks at: Monday to Friday of this week. At the weekend it is the week
 *  that just ended, so Saturday still shows how the week went. */
export function chartWeek(rows: DayColor[] | undefined, childId: string, todayKey: string): ChartDay[] {
  const dow = weekday(todayKey);
  const monday = addDays(todayKey, dow === 0 ? -6 : 1 - dow);
  const mine = new Map((rows ?? []).filter((r) => r.child_id === childId).map((r) => [r.day, r.color]));
  return Array.from({ length: 5 }, (_, i) => {
    const key = addDays(monday, i);
    const color = mine.get(key);
    return { key, letter: LETTER[i + 1], name: NAME[i + 1], today: key === todayKey, ahead: key > todayKey, color: isChartKey(color) ? color : null };
  });
}

/** The last `weeks` school weeks, oldest first (for the phone, where any day can be set). */
export function chartWeeks(rows: DayColor[] | undefined, childId: string, todayKey: string, weeks = 2): ChartDay[][] {
  const out: ChartDay[][] = [];
  const dow = weekday(todayKey);
  const monday = addDays(todayKey, dow === 0 ? -6 : 1 - dow);
  for (let w = weeks - 1; w >= 0; w--) {
    const from = addDays(monday, -7 * w);
    const week = chartWeek(rows, childId, addDays(from, 4));
    out.push(week.map((d) => ({ ...d, today: d.key === todayKey, ahead: d.key > todayKey })));
  }
  return out;
}

/** Today's color for a kid, or null. */
export function colorToday(rows: DayColor[] | undefined, childId: string, todayKey: string): SignalKey | null {
  const c = (rows ?? []).find((r) => r.child_id === childId && r.day === todayKey)?.color;
  return isChartKey(c) ? c : null;
}

/** The week in words, for a screen reader and for a kid who can't see the dots. */
export function weekWords(week: ChartDay[], chart: ColorChart): string {
  const said = week.filter((d) => d.color).map((d) => `${d.today ? "today" : d.name} ${colorLabel(d.color!).toLowerCase()}`);
  if (!said.length) return "No colors yet this week";
  const names = week.filter((d) => d.color && d.today).map((d) => colorName(chart, d.color));
  return `This week: ${said.join(", ")}${names[0] ? `. Today: ${names[0]}` : ""}`;
}
