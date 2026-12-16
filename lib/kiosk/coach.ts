// The Harbor coach — what the wall says to a kid as they work, written for kids with ADHD and
// big behaviors:
//   • Immediate and short — one idea, one breath, right as the step is done (working memory).
//   • Praise the effort, not the kid ("you kept going", not "you're amazing") — it builds
//     persistence; person-praise tends to crumble after a bad moment.
//   • While grounded: name the state plainly, never the misbehavior; always point at the path
//     back ("every step shows you're ready"), so a consequence feels temporary and winnable.
//   • Co-regulate, don't correct: repeated taps on paused fun get a breath, not a scolding.
//   • Variety keeps praise from fading into background noise (novelty matters to an ADHD brain),
//     and wording fits the kid's age.
// Every spoken line here is in the pre-recorded voice library (scripts/voice-phrases.json →
// "coach"), so it is always the warm Harbor voice. `node scripts/check-coach.mjs` checks that.

import { SLIP_FIX_DEFAULT, SLIP_STARTERS } from "@/lib/slips";
import { RANKS } from "@/lib/voyage";

export type AgeBand = "little" | "middle" | "big";

/** Whole years from a "YYYY-MM-DD" birthday to a "YYYY-MM-DD" family day. */
export function ageOn(birthday: string | null | undefined, dayKey: string): number | null {
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthday ?? "");
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayKey);
  if (!b || !d) return null;
  const [by, bm, bd] = [Number(b[1]), Number(b[2]), Number(b[3])];
  const [dy, dm, dd] = [Number(d[1]), Number(d[2]), Number(d[3])];
  return dy - by - (dm < bm || (dm === bm && dd < bd) ? 1 : 0);
}

/** Little (≤6), middle (7–8) or big (9+); a kid with no birthday gets the middle voice. */
export function ageBand(birthday: string | null | undefined, dayKey: string): AgeBand {
  const a = ageOn(birthday, dayKey);
  if (a == null) return "middle";
  return a <= 6 ? "little" : a <= 8 ? "middle" : "big";
}

// ── While grounded ───────────────────────────────────────────────────────────

/** A step finished while grounded. */
export const GROUNDED_STEP: Record<AgeBand, string[]> = {
  little: [
    "You did it! That's how we get our fun back.",
    "Great job! One step closer.",
    "Wow, you did that all by yourself!",
    "High five! You're showing me you can.",
    "Yes! Your hard work counts.",
    "Look at you go!",
  ],
  middle: [
    "Nice! Every step shows you're ready for your fun again.",
    "That's how you earn trust back, one step at a time.",
    "You're doing the hard part. That matters.",
    "Even on a tough day, you're getting it done.",
    "That step counts. I see you trying.",
    "You're proving you can do hard things.",
  ],
  big: [
    "Solid. Every step shows you're ready to have your fun back.",
    "Being grounded doesn't last. What you do right now is what counts.",
    "That's responsibility. Keep stacking wins.",
    "You're turning the day around, one step at a time.",
    "Hard day, good choices. That's growth.",
    "That's the kind of effort that earns trust back.",
  ],
};

/** A whole routine finished while grounded (but not yet the whole day). */
export const GROUNDED_ROUTINE_DONE = [
  "Routine done! That's a big step toward getting your fun back.",
  "You finished it, even on a hard day. That takes strength.",
  "All done! You're showing you're ready.",
];

/** Every routine today finished while grounded — the grown-ups get told. */
export const GROUNDED_DAY_DONE = "You finished everything today! I'm letting your grown-up know.";

/** Opening their screen while grounded: name it plainly, point at the way back. */
export const GROUNDED_OPEN: Record<AgeBand, string> = {
  little: "Fun is paused today. Let's do our steps together!",
  middle: "You're grounded right now, so fun is paused. Every step you finish helps.",
  big: "You're grounded, so fun is paused for now. Finish your routines and show you're ready.",
};

/** Tapping a fun step that's paused. */
export const GROUNDED_PAUSED: Record<AgeBand, string> = {
  little: "That one is paused right now. Let's do a different step!",
  middle: "That's paused while you're grounded. Keep going, you're earning it back.",
  big: "That's paused while you're grounded. Finish your routines to earn it back.",
};

/** Several taps on paused fun in a row — big feelings get a breath, not a lecture. */
export const GROUNDED_FRUSTRATED = "It's okay to feel frustrated. Take a slow breath with me. You can do this.";

// ── Every day ────────────────────────────────────────────────────────────────

/** A finished step on a normal day: mostly what they DID, with a few playful ones for spark. */
export const STEP_PRAISE = [
  "Nice work",
  "You did it",
  "Way to go",
  "High five",
  "Boom",
  "Great job",
  "So proud of you",
  "You kept going",
  "Great focus",
  "You remembered",
  "One more done",
  "You're on a roll",
  "Look at you go",
  "That's taking care of yourself",
];

/** A kid's first time on their own screen (components/kiosk/tour/KidIntro): four things, each
 *  short enough to say in a breath, said as the part it's about lights up. */
export const KID_INTRO_LINES = {
  do: "Do the step. Then tap here.",
  boat: "Your boat sails closer every time.",
  stars: "These are your stars. Spend them in the store.",
  break: "Need a minute? Tap I need a break.",
} as const;

// ── ADHD support (lib/kiosk/focus.ts) ────────────────────────────────────────

/** Said once as a routine begins: the plan for when the bell rings. An if-then plan made ahead
 *  of time is what gets followed in the moment. */
export const FOCUS_PLAN = "When the bell rings, come back here.";
/** A step finished inside its time: what they DID, in a few words. */
export const FOCUS_ONTIME = ["You stayed with it.", "Right on time.", "You kept your mind on it.", "Start to finish. Nice.", "That's focus."];
/** A step finished after the bell. Coming back is the hard part, so that's what gets noticed;
 *  the drifting is never mentioned. */
export const FOCUS_BACK = ["You came back to it. That's the hard part.", "You got back on track. Nice.", "You noticed, and you came back.", "Back on it, and done."];
/** They answered the bell with "Still going". */
export const FOCUS_STILL = "OK. Keep going.";
/** A move break is over. */
export const FOCUS_MOVED = "Nice moving. Back to your step.";
/** What each move break says (the moves themselves are in lib/kiosk/focus.ts). */
export const MOVE_SAY = {
  jumps: "Ten big jumps. Go!",
  run: "Run on the spot. Fast feet!",
  frog: "Frog jumps. Down low, then up high!",
  push: "Push the wall as hard as you can.",
  reach: "Reach up high. Now touch your toes.",
  squeeze: "Squeeze your hands tight. Now let go.",
} as const;

/** Every line the coach can say — the voice library must hold each one. */
// ── Slips, and the bin ──────────────────────────────────────────────────────────────────────
// What happened is said once, plainly. Everything after that is about making it right. Never a
// telling-off, never a name called out across the kitchen.

/** A slip arrives on a kid's own screen. */
export const SLIP_NEW = "A slip. Here is what makes it right.";
/** Their slips page opens with something still to do. */
export const SLIP_OPEN = "Here is what to make right.";
/** They made one right. */
export const SLIP_FIXED = ["Made right. Thank you.", "That is made right.", "Fixed. Nice."];
/** That was the last one. */
export const SLIP_ALL_FIXED = "All made right.";
/** A grown-up looked and it isn't done yet. */
export const SLIP_NOT_YET = "Not yet. Have another look.";
/** A quick tap on a button that takes a hold. */
export const SLIP_HOLD = "Press and hold when it is done.";
/** The good day's stars land, the same evening. */
export const SLIP_GOOD_DAY = "That was a good day.";
/** A thing is in the bin. */
export const BIN_IN = "It is in the bin for now. Here is when it comes back.";
export const BIN_SOONER = "Make everything right and it comes back sooner.";
export const BIN_BACK = "It is back.";
export const SLIP_LINES: string[] = [SLIP_NEW, SLIP_OPEN, ...SLIP_FIXED, SLIP_ALL_FIXED, SLIP_NOT_YET, SLIP_HOLD, SLIP_GOOD_DAY, BIN_IN, BIN_SOONER, BIN_BACK];

// ── The voyage (lib/voyage.ts): a kid's rank. What's said names what they DID. ──────────────
/** Their voyage page opens. */
export const VOYAGE_OPEN = "This is your voyage. Every step you finish is a mile.";
/** A new rank, before the rank's own line. */
export const RANK_UP = "A new rank.";
/** A full week: the family's goal of good days is made. */
export const WEEK_MADE = "A full week. You kept going.";
export const VOYAGE_LINES: string[] = [VOYAGE_OPEN, RANK_UP, WEEK_MADE, ...RANKS.map((r) => r.said)];

export const COACH_LINES: string[] = [
  ...new Set([
  ...Object.values(KID_INTRO_LINES),
  FOCUS_PLAN,
  ...FOCUS_ONTIME,
  ...FOCUS_BACK,
  FOCUS_STILL,
  FOCUS_MOVED,
  ...Object.values(MOVE_SAY),
  ...Object.values(GROUNDED_STEP).flat(),
  ...GROUNDED_ROUTINE_DONE,
  GROUNDED_DAY_DONE,
  ...Object.values(GROUNDED_OPEN),
  ...Object.values(GROUNDED_PAUSED),
  GROUNDED_FRUSTRATED,
  ...STEP_PRAISE,
  ...SLIP_LINES,
  // (The starter slips and what makes each right: a family that keeps them hears Harbor's voice.)
  ...SLIP_STARTERS.flatMap((x) => [x.title, x.fix]),
  SLIP_FIX_DEFAULT,
  ...VOYAGE_LINES,
  ]),
];

const lastPick = new Map<readonly string[], number>();

/** A line from the list, never the same one twice in a row. */
export function pickLine(lines: readonly string[]): string {
  if (lines.length <= 1) return lines[0] ?? "";
  let i = Math.floor(Math.random() * lines.length);
  if (i === lastPick.get(lines)) i = (i + 1) % lines.length;
  lastPick.set(lines, i);
  return lines[i];
}
