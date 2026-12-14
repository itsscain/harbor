// ADHD support ("focus") — how the wall guides a kid whose attention drifts. A grown-up switches
// it on for one kid (phone: Family → the kid → About → "ADHD support"; children.settings.focus).
// The wall never prints the word: the kid's screen is simply built differently.
//
// What it does, and how sure the research is about each piece (checked against the papers,
// 2026-12; say no more than this anywhere — in the app, a guide or marketing). None of it is
// treatment, and it helps while it's on the wall, not after: Harbor is an organizer.
//
//   WELL SUPPORTED
//   • ONE step on screen, said aloud, and it stays there — working memory is weaker on average
//     in kids with ADHD (Martinussen et al. 2005, a meta-analysis), multi-step instructions get
//     lost, and structure with clear single instructions helps by itself (Hornstra et al. 2021).
//   • "Still going" — answering the bell is self-monitoring, which improved on-task behavior in
//     classroom studies (Reid, Trout & Schartz 2005).
//   • Praise right away, for what they DID — immediate feedback helps every kid, a little more
//     with ADHD (Luman et al. 2005). No new prizes: extra rewards can undo themselves.
//
//   REASONABLE, LESS TESTED
//   • Time you can SEE (a ring that drains) — timing is less accurate in lab tasks (Zheng et al.
//     2022); nobody has tested a ring like this one. It is OPTIONAL ("Time ring and bell",
//     children.settings.focusClock): many kids with ADHD are anxious too, and a clock can press.
//     It has no numbers to race, nothing red, no way to fail, and "Still going" buys more time.
//   • The bell — when a step's time is used up the wall rings and says the step again, by name,
//     three times at most, then tells a grown-up once. Remembering "at a time" is the weak spot;
//     remembering "when something cues me" is not (Talbot et al. 2018: a small set of studies).
//   • A plan made before they start — "When the bell rings, come back here", an if-then plan
//     (Gawrilow & Gollwitzer 2008: one lab, single sessions).
//
//   NOT SHOWN TO HELP FOCUS (kept for what it is)
//   • Move breaks — the evidence is for about 20 minutes of real exercise (Pontifex et al. 2013;
//     Sibbick et al. 2022 found nothing under 10 minutes). A 20-second move break is an allowed
//     way to move and a clean way back to the step; never call it more.
//
// Coming BACK is what earns the praise: drifting is never named and never counted against them.
//
// Pure: the rules live here, the running clocks in focusClock.ts, the screens in
// components/kiosk/focus/*. `node scripts/check-focus.mjs` checks every rule below.

import { stepMinutes } from "./steps";
import { MOVE_SAY } from "./coach";

type StepLike = { label: string; hint?: string | null; duration_min: number | null; is_fun?: boolean; kind?: string | null };
type KidLike = { settings: Record<string, unknown> | null } | null | undefined;

/** How many times the wall rings for one step before it goes quiet. */
export const FOCUS_ASKS = 3;
/** A bell nobody answered rings again after this. */
export const FOCUS_REASK_MS = 3 * 60_000;
/** A step with no time of its own gets between these many minutes. */
export const FOCUS_MIN_MIN = 2;
export const FOCUS_MAX_MIN = 5;
/** After a move break the button rests this long (it's a reset, not a way out). */
export const MOVE_REST_MS = 4 * 60_000;

/** ADHD support is on for this kid. */
export function focusOn(child: KidLike): boolean {
  return child?.settings?.focus === true;
}
/** Their steps are timed: the ring, and the bell when it runs out. On with ADHD support unless
 *  a grown-up switches "Time ring and bell" off (for a kid a clock makes anxious). */
export function focusTimes(child: KidLike): boolean {
  return focusOn(child) && child?.settings?.focusClock !== false;
}
/** A grown-up's phone hears when this kid has been on one step a long while (on unless switched off). */
export function focusTells(child: KidLike): boolean {
  return focusTimes(child) && child?.settings?.focusTell !== false;
}

/** How long a step gets before the wall rings. A step that says its own time ("Read for 20
 *  minutes") gets that and a minute's grace; any other gets a fair share of the routine's time
 *  that's left, kept between two and five minutes. Nothing rings for the fun at the end, or for
 *  a step done with a grown-up (they're already there). */
export function stepAllowMin(step: StepLike, ctx: { closesIn: number | null; left: number }): number | null {
  if (step.is_fun || step.kind === "together") return null;
  const own = stepMinutes(step);
  if (own != null) return own + 1;
  const fair = ctx.closesIn != null && ctx.closesIn > 0 && ctx.left > 0 ? Math.floor(ctx.closesIn / ctx.left) : FOCUS_MAX_MIN;
  return Math.max(FOCUS_MIN_MIN, Math.min(FOCUS_MAX_MIN, fair));
}

/** One kid's step, being timed. */
export type FocusClock = {
  /** day:child:step — a new step is a new clock. */
  key: string;
  childId: string;
  stepId: string;
  routineId: string;
  /** When they began the step. */
  startedAt: number;
  /** The step's own allowance. */
  allowMs: number;
  /** The stretch of time they're in now: from → dueAt. */
  from: number;
  dueAt: number;
  /** Bells rung so far. */
  asks: number;
  /** A bell is on screen, unanswered. */
  waiting: boolean;
  /** A grown-up has been told. */
  told: boolean;
};

export function newClock(c: { key: string; childId: string; stepId: string; routineId: string; allowMin: number }, now: number): FocusClock {
  const allowMs = Math.max(1, c.allowMin) * 60_000;
  return { key: c.key, childId: c.childId, stepId: c.stepId, routineId: c.routineId, startedAt: now, allowMs, from: now, dueAt: now + allowMs, asks: 0, waiting: false, told: false };
}

/** What the wall should do about a clock right now. */
export type FocusPhase =
  /** Time is still draining. */
  | "going"
  /** Ring now. */
  | "ask"
  /** Rang, and nobody has answered yet. */
  | "waiting"
  /** Rang three times: tell a grown-up (once). */
  | "tell"
  /** Nothing more to do; the step just stays on screen. */
  | "quiet";

export function focusPhase(c: FocusClock, now: number): FocusPhase {
  if (now < c.dueAt) return c.waiting ? "waiting" : "going";
  if (c.asks < FOCUS_ASKS) return "ask";
  return c.told ? "quiet" : "tell";
}

/** The bell rang. */
export function afterAsk(c: FocusClock, now: number): FocusClock {
  return { ...c, asks: c.asks + 1, waiting: true, from: now, dueAt: now + FOCUS_REASK_MS };
}
/** How much longer "Still going" buys: half the step's time again, two to five minutes. */
export function extendMs(c: FocusClock): number {
  return Math.max(FOCUS_MIN_MIN * 60_000, Math.min(FOCUS_MAX_MIN * 60_000, Math.round(c.allowMs / 2)));
}
/** They answered: "Still going" (or they touched their step, which says the same). */
export function afterAnswer(c: FocusClock, now: number): FocusClock {
  if (!c.waiting) return c;
  return { ...c, waiting: false, from: now, dueAt: now + extendMs(c) };
}
export function afterTold(c: FocusClock): FocusClock {
  return { ...c, told: true };
}

/** How a finished step went, for what the wall says about it: done inside its time, or done
 *  after the bell (they came back to it). Never "late": there's no such thing here. */
export type FocusResult = "ontime" | "back";
/** A tick this soon after the step began can't have been the step: it gets the plain cheer,
 *  not "You stayed with it". */
export const FOCUS_REAL_MS = 20_000;
export function howItWent(c: FocusClock | null | undefined, now: number): FocusResult | null {
  if (!c) return null;
  if (c.asks > 0) return "back";
  return now - c.startedAt >= FOCUS_REAL_MS ? "ontime" : null;
}

/** The share of this stretch that's still ahead (1 → 0), for the ring. Empty while a bell waits. */
export function clockShare(c: FocusClock, now: number): number {
  if (c.waiting) return 0;
  const span = Math.max(1, c.dueAt - c.from);
  return Math.max(0, Math.min(1, (c.dueAt - now) / span));
}

/** "5 min" · "1 min" — whole minutes, rounded up; never seconds (it isn't a countdown). */
export function clockWords(c: FocusClock, now: number): string {
  const min = Math.max(1, Math.ceil((c.dueAt - now) / 60_000));
  return `${min} min`;
}

/** Whole minutes they've been on this step. */
export function minutesOn(c: FocusClock, now: number): number {
  return Math.max(1, Math.round((now - c.startedAt) / 60_000));
}

// ── Move breaks ──────────────────────────────────────────────────────────────

export type Move = {
  id: string;
  /** On the screen, and the first thing said. */
  name: string;
  /** What to do, in one breath. Recorded in the voice library (lib/kiosk/coach.ts). */
  say: string;
  /** Count along this many times… */
  reps: number;
  /** …one every this many seconds. */
  beat: number;
  /** A slow one: right for the evening, when jumping would wind them up. */
  calm: boolean;
};

export const MOVES: Move[] = [
  { id: "jumps", name: "Ten big jumps", say: MOVE_SAY.jumps, reps: 10, beat: 1.5, calm: false },
  { id: "run", name: "Run on the spot", say: MOVE_SAY.run, reps: 10, beat: 1.5, calm: false },
  { id: "frog", name: "Frog jumps", say: MOVE_SAY.frog, reps: 8, beat: 2, calm: false },
  { id: "push", name: "Push the wall", say: MOVE_SAY.push, reps: 8, beat: 2.5, calm: true },
  { id: "reach", name: "Reach up, touch your toes", say: MOVE_SAY.reach, reps: 6, beat: 3, calm: true },
  { id: "squeeze", name: "Squeeze and let go", say: MOVE_SAY.squeeze, reps: 6, beat: 3, calm: true },
];

/** The next move for this kid: the one after their last, so it's never the same twice and every
 *  move gets its turn; only slow ones in the evening (from 6 PM) or when the house is winding
 *  down. `turn` picks where a kid who hasn't moved yet starts. */
export function pickMove(lastId: string | null, calmOnly: boolean, turn: number): Move {
  const pool = MOVES.filter((m) => !calmOnly || m.calm);
  const at = pool.findIndex((m) => m.id === lastId);
  const n = pool.length;
  return pool[at >= 0 ? (at + 1) % n : ((turn % n) + n) % n];
}
