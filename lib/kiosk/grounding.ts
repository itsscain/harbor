import type { KioskGrounding, KioskRoutine, KioskStep } from "./types";

export type ActiveGrounding = {
  g: KioskGrounding;
  dayNum: number; // 1-based day of the grounding (today)
  /** Total grounded days — null while open-ended (on until a grown-up flips it off). */
  total: number | null;
  /** Days remaining incl. today — null while open-ended. */
  daysLeft: number | null;
  lastDay: boolean;
  /** Grounded with no end date: a grown-up switched it on and will switch it off. */
  openEnded: boolean;
};

function dateOnly(s: string): number {
  const x = new Date(`${s}T00:00:00`);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

const DAY = 86_400_000;

/** The child's active grounding (if any), with day-by-day progress derived from
 *  the local clock — so it counts down correctly on an always-on wall. */
export function activeGroundingFor(
  groundings: KioskGrounding[] | undefined,
  childId: string,
): ActiveGrounding | null {
  if (!groundings) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const t = today.getTime();
  for (const g of groundings) {
    if (g.child_id !== childId || g.status !== "active") continue;
    const start = dateOnly(g.started_on);
    const dayNum = Math.max(1, Math.round((t - start) / DAY) + 1);
    if (!g.ends_on) return { g, dayNum, total: null, daysLeft: null, lastDay: false, openEnded: true };
    const end = dateOnly(g.ends_on);
    if (t > end) continue; // fully served → not active anymore
    const total = Math.max(1, Math.round((end - start) / DAY) + 1);
    const daysLeft = Math.max(0, Math.round((end - t) / DAY) + 1);
    return { g, dayNum: Math.min(total, dayNum), total, daysLeft, lastDay: daysLeft <= 1, openEnded: false };
  }
  return null;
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
