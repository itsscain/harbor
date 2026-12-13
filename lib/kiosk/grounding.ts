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
