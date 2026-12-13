import type { KioskGrounding, KioskRoutine, KioskStep } from "./types";
import { dayKeyInTz, formatInTz, formatTimeInTz } from "@/lib/tz";

export type ActiveGrounding = {
  g: KioskGrounding;
  dayNum: number; // 1-based day of the grounding (today)
  /** Total grounded days — null while open-ended (on until a grown-up flips it off). */
  total: number | null;
  /** Days remaining incl. today — null while open-ended. */
  daysLeft: number | null;
  lastDay: boolean;
  /** Grounded with no end: a grown-up switched it on and will switch it off. */
  openEnded: boolean;
  /** The moment it ends (ms), when a grown-up set a time on the switch. */
  endsAt: number | null;
};

function dateOnly(s: string): number {
  const x = new Date(`${s}T00:00:00`);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

const DAY = 86_400_000;

/** The child's active grounding (if any), with day-by-day progress derived from
 *  the local clock — so it counts down correctly on an always-on wall. A grounding with a set
 *  end time (`ends_at`) is over the minute that time passes, whatever its row still says. */
export function activeGroundingFor(
  groundings: KioskGrounding[] | undefined,
  childId: string,
  now: number = Date.now(),
): ActiveGrounding | null {
  if (!groundings) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const t = today.getTime();
  for (const g of groundings) {
    if (g.child_id !== childId || g.status !== "active") continue;
    const start = dateOnly(g.started_on);
    const dayNum = Math.max(1, Math.round((t - start) / DAY) + 1);
    const endsAt = g.ends_at ? Date.parse(g.ends_at) : NaN;
    if (Number.isFinite(endsAt)) {
      if (now >= endsAt) continue; // its time has come
      const last = new Date(endsAt);
      last.setHours(0, 0, 0, 0);
      const daysLeft = Math.max(1, Math.round((last.getTime() - t) / DAY) + 1);
      return { g, dayNum, total: null, daysLeft, lastDay: daysLeft <= 1, openEnded: false, endsAt };
    }
    if (!g.ends_on) return { g, dayNum, total: null, daysLeft: null, lastDay: false, openEnded: true, endsAt: null };
    const end = dateOnly(g.ends_on);
    if (t > end) continue; // fully served → not active anymore
    const total = Math.max(1, Math.round((end - start) / DAY) + 1);
    const daysLeft = Math.max(0, Math.round((end - t) / DAY) + 1);
    return { g, dayNum: Math.min(total, dayNum), total, daysLeft, lastDay: daysLeft <= 1, openEnded: false, endsAt: null };
  }
  return null;
}

/** A grounding with a set time that ended in the last couple of minutes (its row is still there
 *  until the pulse marks it): the wall says so once, calmly, instead of the banner just vanishing. */
export function groundingJustOver(groundings: KioskGrounding[] | undefined, childId: string, now: number): number | null {
  for (const g of groundings ?? []) {
    if (g.child_id !== childId || g.status !== "active" || !g.ends_at) continue;
    const at = Date.parse(g.ends_at);
    if (now >= at && now - at < 120_000) return at;
  }
  return null;
}

/** How much of a timed grounding is still ahead, 0…1 (for the ring that drains on the wall). */
export function groundingLeftShare(a: ActiveGrounding, now: number): number | null {
  if (a.endsAt == null) return null;
  const from = a.g.created_at ? Date.parse(a.g.created_at) : NaN;
  const start = Number.isFinite(from) ? from : dateOnly(a.g.started_on);
  const whole = a.endsAt - start;
  return whole > 0 ? Math.max(0, Math.min(1, (a.endsAt - now) / whole)) : 0;
}

// ── Stars for time off (0098) ────────────────────────────────────────────────────────────
// A family can let a grounded kid trade stars for time off ("Take 1 hour off · 50 stars").
// This is the wall's reading of the rule, for what to show; the trade itself is decided by the
// server (kiosk_ground_time_off), which reads the price from the family's settings.

export type TimeOffSetting = { on: boolean; stars: number; kind: "minutes" | "percent"; amount: number };
export const TIME_OFF_DEFAULT: TimeOffSetting = { on: false, stars: 50, kind: "minutes", amount: 60 };
/** The smallest share of what's left that is worth a trade ("a quarter of what's left"), in minutes. */
export const TIME_OFF_LEAST = 15;

/** households.settings.groundedTimeOff, made safe. */
export function readTimeOff(settings: unknown): TimeOffSetting {
  const v = ((settings ?? {}) as Record<string, unknown>).groundedTimeOff as Partial<TimeOffSetting> | undefined;
  if (!v || typeof v !== "object") return TIME_OFF_DEFAULT;
  const stars = Math.round(Number(v.stars));
  const amount = Math.round(Number(v.amount));
  return {
    on: v.on === true,
    stars: Number.isFinite(stars) ? Math.max(1, Math.min(100_000, stars)) : TIME_OFF_DEFAULT.stars,
    kind: v.kind === "percent" ? "percent" : "minutes",
    amount: Number.isFinite(amount) ? Math.max(1, Math.min(1440, amount)) : TIME_OFF_DEFAULT.amount,
  };
}

export type TimeOffOffer = {
  /** What one trade takes off right now, in minutes. */
  minutes: number;
  stars: number;
  /** ready: they can do it · stars: not enough yet (`need` more) · cap: half has been earned
   *  back · soon: it's nearly over, with less than one whole trade left to go (nothing to buy). */
  state: "ready" | "stars" | "cap" | "soon";
  need: number;
};

/** What the wall offers a grounded kid right now, or null (switched off, or no end time set).
 *  At most half of the grounding as it was first set can be earned back. And a trade is always
 *  the WHOLE thing the family priced ("1 hour off"), never the last few minutes for the full
 *  price: in the last stretch there is nothing to buy. */
export function timeOffOffer(set: TimeOffSetting, a: ActiveGrounding, points: number, now: number): TimeOffOffer | null {
  if (!set.on || a.endsAt == null) return null;
  const left = Math.max(1, Math.ceil((a.endsAt - now) / 60_000));
  const share = set.kind === "percent";
  const want = share ? Math.max(5, Math.ceil((left * Math.min(set.amount, 90)) / 100 / 5) * 5) : set.amount;
  const soon = share ? want < TIME_OFF_LEAST : left < want;
  const minutes = Math.min(want, left);
  const earned = a.g.earned_back_min ?? 0;
  const began = a.g.created_at ? Date.parse(a.g.created_at) : dateOnly(a.g.started_on);
  const room = Math.floor((a.endsAt + earned * 60_000 - began) / 120_000) - earned;
  const need = Math.max(0, set.stars - points);
  return { minutes, stars: set.stars, need, state: soon ? "soon" : minutes > room ? "cap" : need > 0 ? "stars" : "ready" };
}

/** The marks along the way back: a dot for each hour still to go (the last half day), or for
 *  each day still to go (up to two weeks) — something a kid can count. Places 0…1 on the route. */
export function routeMarks(route: { now: number; end: number; totalMin: number }): { unit: "hour" | "day"; at: number[] } | null {
  const leftMin = Math.max(0, (route.end - route.now) * route.totalMin);
  const step = leftMin > 60 && leftMin <= 12 * 60 ? 60 : leftMin > 24 * 60 && leftMin <= 14 * 24 * 60 ? 24 * 60 : 0;
  if (!step || !(route.totalMin > 0)) return null;
  const count = Math.floor((leftMin - 1) / step);
  return count > 0 ? { unit: step === 60 ? "hour" : "day", at: Array.from({ length: count }, (_, i) => route.end - ((i + 1) * step) / route.totalMin) } : null;
}

/** A length of time in words: "30 minutes", "1 hour", "1 hour 30 minutes", "2 days". */
export function spanWords(minutes: number): string {
  return leftWords(minutes * 60_000, 0);
}

/** The whole way back, for the bar on the wall: from when the grounding began to the end as it
 *  was FIRST set. `now` and `end` are places along it (0…1); past `end` is what's been earned
 *  back, so each trade pulls the finish line closer. */
export function groundingRoute(a: ActiveGrounding, now: number): { now: number; end: number; earnedMin: number; totalMin: number } | null {
  if (a.endsAt == null) return null;
  const earnedMin = a.g.earned_back_min ?? 0;
  const from = a.g.created_at ? Date.parse(a.g.created_at) : NaN;
  const began = Number.isFinite(from) ? from : dateOnly(a.g.started_on);
  const first = a.endsAt + earnedMin * 60_000;
  const whole = first - began;
  if (!(whole > 0)) return null;
  const at = (t: number) => Math.max(0, Math.min(1, (t - began) / whole));
  return { now: at(now), end: at(a.endsAt), earnedMin, totalMin: Math.round(whole / 60_000) };
}

/** Is a grounding row still in force? The ONE rule for anything that reads rows itself (the
 *  phone's Today and kid page): active, its set time not yet passed, its last day not yet over.
 *  `todayKey` is the family's date. */
export function groundingInForce(g: { status?: string | null; ends_on?: string | null; ends_at?: string | null }, now: number, todayKey: string): boolean {
  if (g.status != null && g.status !== "active") return false;
  if (g.ends_at) return now < Date.parse(g.ends_at);
  return !g.ends_on || g.ends_on >= todayKey;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** When it ends, the way you'd say it: "6:00 PM" (today), "tomorrow at 8:00 AM",
 *  "Saturday at 8:00 AM" (this week), "Dec 20 at 8:00 AM". */
export function untilWords(endsAt: number, now: number, tz: string): string {
  const time = formatTimeInTz(endsAt, tz);
  const day = dayKeyInTz(endsAt, tz);
  if (day === dayKeyInTz(now, tz)) return time;
  if (day === dayKeyInTz(now + DAY, tz)) return `tomorrow at ${time}`;
  if (endsAt - now < 6 * DAY) return `${formatInTz(endsAt, tz, { weekday: "long" })} at ${time}`;
  return `${formatInTz(endsAt, tz, { month: "short", day: "numeric" })} at ${time}`;
}

/** How long that is from now, in plain words a kid can hold on to: "20 minutes",
 *  "2 hours 10 minutes", "1 day 3 hours", "4 days". Never seconds: it isn't a countdown. */
export function leftWords(endsAt: number, now: number): string {
  const min = Math.max(0, Math.ceil((endsAt - now) / 60_000));
  if (min <= 1) return "1 minute";
  if (min < 60) return plural(min, "minute");
  const hours = Math.floor(min / 60);
  if (hours < 24) return min % 60 ? `${plural(hours, "hour")} ${plural(min % 60, "minute")}` : plural(hours, "hour");
  const days = Math.floor(hours / 24);
  return hours % 24 && days < 3 ? `${plural(days, "day")} ${plural(hours % 24, "hour")}` : plural(hours % 24 >= 12 ? days + 1 : days, "day");
}

/** While a child is grounded, the steps a grown-up marked "fun" (story time, free time…) are
 *  paused — unless that grounding leaves fun on. */
export function funPausedFor(groundings: KioskGrounding[] | undefined, childId: string): boolean {
  const a = activeGroundingFor(groundings, childId);
  return !!a && a.g.pause_fun !== false;
}

/** A paused step can't be checked off and doesn't count toward finishing its routine. */
export function stepPaused(step: Pick<KioskStep, "is_fun">, funPaused: boolean): boolean {
  return funPaused && step.is_fun === true;
}

/** The steps that must be done to finish a routine today. A plain routine: every task that
 *  isn't paused. A First→Then board: the "Then" step — or "First" while a paused "Then" (the
 *  treat) is waiting out a grounding. */
export function stepsToFinish(routine: Pick<KioskRoutine, "type">, steps: KioskStep[], funPaused: boolean): KioskStep[] {
  if (routine.type === "first_then") {
    const first = steps.find((s) => s.step_type === "first");
    const then = steps.find((s) => s.step_type === "then");
    const finisher = then && !stepPaused(then, funPaused) ? then : first;
    return finisher ? [finisher] : [];
  }
  return steps.filter((s) => s.step_type === "task" && !stepPaused(s, funPaused));
}
