// What a slip sets off. ONE description of a family's plan (households.settings.discipline):
// the phone writes it, the wall shows it to the kid, the server reads it. The DATABASE does the
// issuing (0101: slip_discipline, slip_charge, consequence_issue), so the same thing happens
// whoever logs a slip and wherever. This file issues nothing: it reads the plan, says it in
// words, and offers the plans a family starts from.
//
// THE PLAN, in order:
// · A SMALL slip (forgot it, left it undone) costs nothing when it's logged. Making it right is
//   the consequence. One still not made right at the kid's evening check costs a few stars.
// · A broken RULE costs a few stars at once. Made right fast, half come back.
// · A SERIOUS slip costs more, and can set off one short step of its own, at once.
// · THE DAY'S STEPS (off unless a family wants them): at the 3rd, 4th… slip of a day, one short
//   step — a make-up job, a thing in the bin, grounded until morning. Harbor either reminds the
//   grown-up, who decides ("ask"), or does it ("auto").
// Everything issued is written down (`consequences`), has an end the kid can see and a way to
// end it sooner, is over by the next morning, and can be taken back by a grown-up.
//
// HOW SURE THE RESEARCH IS (checked 2026-12; say no more than this anywhere):
// · What makes a consequence work is that it is the same every time and comes at once, not that
//   it is big or long (moderate support; for kids with ADHD "at once" is the best-supported
//   part). Longer or harsher is not shown to work better. So: small, immediate, over by morning.
// · Taking a few stars for a broken rule ("response cost") did about as well as rewards in small
//   studies of kids with ADHD, when rewards came first and the cost was small. Costs that pile
//   up make kids give up. So nothing is taken from a kid who hasn't been earning, never below
//   zero, never more in a day than a third of their usual day, and none under the plan's age.
//   The sizes are Harbor's choices, not findings.
// · A short extra job, a thing put away for part of a day and grounding until morning are what
//   parent-training programs use. None has been tested by itself, and nobody has tested lengths.
// · Steps that climb with the day's count are NOT tested, and they land hours after the first
//   slip. So they are off unless a family switches them on, three at most, and by default Harbor
//   only reminds the grown-up.
// · For hurting someone or breaking things on purpose, programs act at once with a short
//   calm-down. Harbor is an organizer: it does not manage dangerous behavior, and the phone says so.
// · Nobody has tested consequences issued by an app. Say "the same every time"; never "proven",
//   never "works better than a parent".

import type { DayGradeRow } from "@/lib/grade";

export type Step = "calm" | "job" | "bin" | "ground";
export const STEPS: Step[] = ["calm", "job", "bin", "ground"];
export type Rung = { at: number; do: Step };
export type Job = { title: string; icon: string | null };

export type Plan = {
  on: boolean;
  /** Stars a slip costs: a broken rule, a serious one, and a small one left undone (0 = none). */
  stars: { rule: number; serious: number; undone: number };
  /** The most stars a day can cost (0 = no number of the family's own). */
  cap: number;
  /** Made right inside this many minutes: half the stars come back (0 = off). */
  fast: number;
  /** The day's steps: off, Harbor reminds the grown-up, or Harbor does them. */
  ladder: "off" | "ask" | "auto";
  rungs: Rung[];
  /** A serious slip's own step, at once. */
  serious: Step | null;
  /** The make-up jobs, given in turn. */
  jobs: Job[];
  /** The morning a thing comes out of the bin and a grounding ends ("07:00"). */
  until: string;
  /** Stars, make-up jobs and grounding are for kids of this age and up. */
  from: number;
};

export const RUNGS_MOST = 3;
export const JOBS_MOST = 8;
export const STARS_MOST = 50;
export const FROM_DEFAULT = 7;
/** Under this age a thing in the bin is back within a few hours, never overnight. */
export const BIN_SHORT_UNDER = 8;
export const BIN_SHORT_HOURS = 3;

const int = (v: unknown, lo: number, hi: number, fallback: number): number => {
  const n = Math.round(Number(v));
  return v != null && v !== "" && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
};
const isStep = (v: unknown): v is Step => typeof v === "string" && (STEPS as string[]).includes(v);

/** households.settings → the plan, made safe. */
export function readPlan(householdSettings: unknown): Plan {
  const d = (((householdSettings ?? {}) as Record<string, unknown>).discipline ?? {}) as Record<string, unknown>;
  const s = (d.stars ?? {}) as Record<string, unknown>;
  const rungs: Rung[] = [];
  if (Array.isArray(d.rungs)) {
    for (const r of d.rungs as unknown[]) {
      const v = (r ?? {}) as Record<string, unknown>;
      // (The 2nd slip of a day at the earliest: the first always stands by itself.)
      const at = Math.round(Number(v.at));
      if (!(at >= 2 && at <= 8) || !isStep(v.do) || rungs.some((x) => x.at === at)) continue;
      rungs.push({ at, do: v.do });
      if (rungs.length >= RUNGS_MOST) break;
    }
  }
  const jobs: Job[] = [];
  if (Array.isArray(d.jobs)) {
    for (const j of d.jobs as unknown[]) {
      const v = (j ?? {}) as Record<string, unknown>;
      const title = typeof v.title === "string" ? v.title.trim().slice(0, 60) : "";
      if (!title || jobs.some((x) => x.title.toLowerCase() === title.toLowerCase())) continue;
      jobs.push({ title, icon: typeof v.icon === "string" && v.icon ? v.icon.slice(0, 16) : null });
      if (jobs.length >= JOBS_MOST) break;
    }
  }
  return {
    on: d.on === true,
    stars: { rule: int(s.rule, 0, STARS_MOST, 0), serious: int(s.serious, 0, STARS_MOST, 0), undone: int(s.undone, 0, STARS_MOST, 0) },
    cap: int(d.cap, 0, 100, 0),
    fast: int(d.fast, 0, 120, 0),
    ladder: d.ladder === "auto" ? "auto" : d.ladder === "ask" ? "ask" : "off",
    rungs: rungs.sort((a, b) => a.at - b.at),
    serious: isStep(d.serious) ? d.serious : null,
    jobs,
    until: typeof d.until === "string" && /^\d{1,2}:\d{2}$/.test(d.until) ? d.until : "07:00",
    from: int(d.from, 4, 12, FROM_DEFAULT),
  };
}

/** What's stored (the database reads exactly these keys). A family cap of 0 is left out: the
 *  limit of a third of a kid's usual day still holds. */
export function planJson(plan: Plan): Record<string, unknown> {
  return {
    on: plan.on,
    stars: { rule: plan.stars.rule, serious: plan.stars.serious, undone: plan.stars.undone },
    ...(plan.cap > 0 ? { cap: plan.cap } : {}),
    fast: plan.fast,
    ladder: plan.ladder,
    rungs: plan.rungs.slice(0, RUNGS_MOST).map((r) => ({ at: r.at, do: r.do })),
    serious: plan.serious ?? "",
    jobs: plan.jobs.slice(0, JOBS_MOST).map((j) => ({ title: j.title, ...(j.icon ? { icon: j.icon } : {}) })),
    until: plan.until,
    from: plan.from,
  };
}

// ── The plans a family starts from ───────────────────────────────────────────────────────────

/** Short jobs (five to twenty minutes), not anyone's usual chore. */
export const JOB_STARTERS: Job[] = [
  { title: "Wipe the table", icon: "🧽" },
  { title: "Sweep the kitchen floor", icon: "🧹" },
  { title: "Take out the trash", icon: "🗑️" },
  { title: "Fold a basket of laundry", icon: "🧺" },
  { title: "Wipe the bathroom sink", icon: "🧼" },
  { title: "Tidy the shoes by the door", icon: "👟" },
  { title: "Water the plants", icon: "🌱" },
  { title: "Clean a window", icon: "🪟" },
];

export type PresetKey = "notes" | "steady" | "firm";
export const PRESETS: { key: PresetKey; name: string; blurb: string }[] = [
  { key: "notes", name: "Notes only", blurb: "A slip is written down and made right. Nothing else happens by itself." },
  { key: "steady", name: "Steady", blurb: "A broken rule costs a few stars at once. At the third slip of a day Harbor reminds you of the next step, and you decide." },
  { key: "firm", name: "Firm", blurb: "The same costs, and the next step happens by itself: a make-up job, a thing in the bin, grounded until morning." },
];

/** What one finished step usually earns in this family (their own last two weeks): the size
 *  every cost is measured against, so a cost means the same in a house where a step earns one
 *  star and one where it earns five. */
export function typicalStep(rows: { delta: number; reason: string | null }[] | undefined): number {
  const earned = (rows ?? []).filter((r) => r.delta > 0 && (r.reason === "step" || r.reason === "chore"));
  if (!earned.length) return 1;
  return Math.max(1, Math.round(earned.reduce((sum, r) => sum + r.delta, 0) / earned.length));
}

export function presetPlan(key: PresetKey, step: number, keep?: Plan): Plan {
  const u = Math.max(1, Math.min(10, Math.round(step)));
  const jobs = keep?.jobs.length ? keep.jobs : JOB_STARTERS.slice(0, 4);
  const until = keep?.until ?? "07:00";
  const from = keep?.from ?? FROM_DEFAULT;
  if (key === "notes") return { ...(keep ?? presetPlan("steady", u)), on: false };
  if (key === "firm") {
    return { on: true, stars: { rule: u, serious: 3 * u, undone: u }, cap: 4 * u, fast: 15, ladder: "auto", rungs: [{ at: 3, do: "job" }, { at: 4, do: "bin" }, { at: 6, do: "ground" }], serious: "bin", jobs, until, from };
  }
  return { on: true, stars: { rule: u, serious: 2 * u, undone: Math.max(1, Math.round(u / 2)) }, cap: 3 * u, fast: 15, ladder: "ask", rungs: [{ at: 3, do: "job" }, { at: 5, do: "bin" }], serious: "calm", jobs, until, from };
}

const same = (a: Plan, b: Plan) =>
  a.stars.rule === b.stars.rule && a.stars.serious === b.stars.serious && a.stars.undone === b.stars.undone && a.cap === b.cap && a.fast === b.fast && a.ladder === b.ladder && a.serious === b.serious && JSON.stringify(a.rungs) === JSON.stringify(b.rungs);

/** Which starting plan this is, or the family's own. */
export function presetOf(plan: Plan, step: number): PresetKey | "own" {
  if (!plan.on) return "notes";
  if (same(plan, presetPlan("steady", step))) return "steady";
  if (same(plan, presetPlan("firm", step))) return "firm";
  return "own";
}

// ── Saying it ────────────────────────────────────────────────────────────────────────────────

export const starWords = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;
export const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;

export const STEP_NAME: Record<Step, string> = { calm: "A calm-down break", job: "A make-up job", bin: "A thing in the bin", ground: "Grounded until morning" };
export const STEP_SHORT: Record<Step, string> = { calm: "Calm-down", job: "Make-up job", bin: "The bin", ground: "Grounded" };

/** A kid's age in whole years, or null with no birthday on file. */
export function ageOn(birthday: string | null | undefined, now: number): number | null {
  if (!birthday) return null;
  const b = Date.parse(`${birthday.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(b)) return null;
  const d = new Date(now);
  const born = new Date(b);
  let age = d.getUTCFullYear() - born.getUTCFullYear();
  if (d.getUTCMonth() < born.getUTCMonth() || (d.getUTCMonth() === born.getUTCMonth() && d.getUTCDate() < born.getUTCDate())) age--;
  return age;
}

/** "07:00" → "7:00 AM". */
export function clockWords(hm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hm);
  if (!m) return hm;
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}
export const minuteWords = (min: number) => clockWords(`${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`);

export type PlanKid = {
  /** Whole years, or null when there's no birthday (then everything applies). */
  age: number | null;
  /** They have something that could go in the bin. */
  hasThings: boolean;
  /** The minute of the family's day their evening check comes. */
  checkAt: number;
};

/** Do stars, make-up jobs and grounding apply to this kid? */
export const oldEnough = (plan: Plan, age: number | null) => age == null || age >= plan.from;

/** What a step is for THIS kid, or null when it isn't given to them. A thing in the bin with
 *  nothing to put away becomes a make-up job, as in the database. */
export function stepFor(plan: Plan, step: Step, kid: PlanKid): Step | null {
  const real = step === "bin" && !kid.hasThings ? "job" : step;
  if ((real === "job" || real === "ground") && !oldEnough(plan, kid.age)) return null;
  return real;
}

const stepSaid = (plan: Plan, step: Step, kid: PlanKid, who: "kid" | "grownup"): string => {
  const your = who === "kid" ? "your" : "their";
  if (step === "calm") return "a calm-down break";
  if (step === "job") return "a make-up job";
  if (step === "ground") return `grounded until ${clockWords(plan.until)} tomorrow`;
  return kid.age != null && kid.age < BIN_SHORT_UNDER ? `one of ${your} things in the bin for ${BIN_SHORT_HOURS} hours` : `one of ${your} things in the bin until ${clockWords(plan.until)} tomorrow`;
};

/** The plan as plain lines, for one kid: the card on their own screen (`kid`) and the phone
 *  (`grownup`). Only what really applies to them is said. */
export function planLines(plan: Plan, kid: PlanKid, who: "kid" | "grownup"): string[] {
  if (!plan.on) return [];
  const stars = oldEnough(plan, kid.age);
  const out: string[] = [];
  out.push(stars && plan.stars.undone > 0 ? `A small slip: make it right. Still undone at ${minuteWords(kid.checkAt)}, it costs ${starWords(plan.stars.undone)}.` : "A small slip: make it right.");
  out.push(
    stars && plan.stars.rule > 0
      ? `A broken rule costs ${starWords(plan.stars.rule)}.${plan.fast > 0 ? ` Made right inside ${plan.fast} minutes, half come back.` : ""}`
      : "A broken rule: make it right.",
  );
  const seriousStep = plan.serious ? stepFor(plan, plan.serious, kid) : null;
  const cost = stars && plan.stars.serious > 0 ? `costs ${starWords(plan.stars.serious)}` : null;
  if (cost || seriousStep) out.push(`A serious slip ${[cost, seriousStep ? `brings ${stepSaid(plan, seriousStep, kid, who)}` : null].filter(Boolean).join(" and ")}.`);
  if (plan.ladder !== "off") {
    for (const r of plan.rungs) {
      const step = stepFor(plan, r.do, kid);
      if (!step) continue;
      out.push(plan.ladder === "auto" ? `The ${nth(r.at)} slip in a day brings ${stepSaid(plan, step, kid, who)}.` : `The ${nth(r.at)} slip in a day: a grown-up can give ${stepSaid(plan, step, kid, who)}.`);
    }
  }
  if (stars && plan.cap > 0 && (plan.stars.rule > 0 || plan.stars.serious > 0 || plan.stars.undone > 0)) out.push(`Never more than ${starWords(plan.cap)} in a day.`);
  return out;
}

/** The level one of those lines is about (so a screen can give it its color), or null. */
export const planLineLevel = (line: string): 1 | 2 | 3 | null => (line.startsWith("A small slip") ? 1 : line.startsWith("A broken rule") ? 2 : line.startsWith("A serious slip") ? 3 : null);

/** The step the plan names for this many slips today (the day's steps), or null. */
export function rungAt(plan: Plan, countToday: number, kid: PlanKid): { at: number; step: Step } | null {
  if (!plan.on || plan.ladder === "off") return null;
  const r = plan.rungs.find((x) => x.at === countToday);
  const step = r ? stepFor(plan, r.do, kid) : null;
  return r && step ? { at: r.at, step } : null;
}

// ── What was issued ──────────────────────────────────────────────────────────────────────────

export type Consequence = {
  id: string;
  child_id: string;
  slip_id: string | null;
  kind: "stars" | Step;
  stars: number;
  /** Stars that came back (made right fast). */
  back: number;
  label: string;
  ref_id: string | null;
  rung: number | null;
  day: string;
  created_at: string;
  undone_at: string | null;
};

const standing = (c: Consequence) => !c.undone_at;

/** What one slip set off (and still stands), stars first. */
export function consequencesOf(list: Consequence[] | undefined, slipId: string): Consequence[] {
  return (list ?? []).filter((c) => c.slip_id === slipId && standing(c)).sort((a, b) => Number(b.kind === "stars") - Number(a.kind === "stars") || (a.created_at < b.created_at ? -1 : 1));
}

/** One consequence in the words the kid's screen and the phone use. */
export function consequenceWords(c: Consequence): string {
  if (c.kind !== "stars") return c.label;
  if (c.back >= c.stars) return `Cost ${starWords(c.stars)}. All came back.`;
  return c.back > 0 ? `Cost ${starWords(c.stars)}. ${c.back} came back.` : `Cost ${starWords(c.stars)}.`;
}

/** What one slip set off, in one line ("Cost 5 stars. A make-up job: Wipe the table"), or null. */
export function slipCostLine(list: Consequence[] | undefined, slipId: string): string | null {
  const mine = consequencesOf(list, slipId);
  return mine.length ? mine.map(consequenceWords).join(" ") : null;
}

/** One kid's family day: the stars it cost (what came back taken off) and the steps given. */
export function dayCost(list: Consequence[] | undefined, childId: string, dayKey: string): { stars: number; steps: Consequence[] } {
  const mine = (list ?? []).filter((c) => c.child_id === childId && c.day === dayKey && standing(c));
  return { stars: mine.filter((c) => c.kind === "stars").reduce((sum, c) => sum + Math.max(0, c.stars - c.back), 0), steps: mine.filter((c) => c.kind !== "stars") };
}

/** What a grown-up is told when a slip is logged: what Harbor did, in one sentence. */
export function issuedWords(mine: Consequence[]): string | null {
  if (!mine.length) return null;
  const stars = mine.filter((c) => c.kind === "stars").reduce((sum, c) => sum + c.stars, 0);
  const steps = mine.filter((c) => c.kind !== "stars").map((c) => c.label);
  const parts = [stars > 0 ? `It cost ${starWords(stars)}` : null, ...steps].filter((x): x is string => !!x);
  return parts.length ? `${parts.join(". ")}.` : null;
}

// ── When to ease off ─────────────────────────────────────────────────────────────────────────

export type EaseSign = { kind: "line" | "steps" | "ratio"; text: string };

/** Signs a plan is too much for one kid right now (their last 7 kept days). Programs read these
 *  as "change the plan", never "push harder": a line missed most days, the last step reached on
 *  several days, far more slips than stars given by hand. */
export function easeSigns(input: { name: string; grades: DayGradeRow[]; consequences: Consequence[]; childId: string; todayKey: string; plan: Plan; slips7: number; praise7: number }): EaseSign[] {
  const { name, childId, todayKey, plan } = input;
  const out: EaseSign[] = [];
  const days = input.grades.filter((d) => d.child_id === childId && d.day < todayKey).slice(-7);
  const missed = days.filter((d) => d.pct < d.line).length;
  if (days.length >= 5 && missed >= 3 && missed / days.length > 0.5) {
    out.push({ kind: "line", text: `${name} was under the line on ${missed} of the last ${days.length} days. A line that's met on most days teaches more than one that isn't: ease it, or count fewer kinds of slip for a while.` });
  }
  const last = plan.rungs[plan.rungs.length - 1];
  if (plan.on && plan.ladder !== "off" && last) {
    const top = new Set(input.consequences.filter((c) => c.child_id === childId && !c.undone_at && c.rung === last.at && c.day < todayKey).map((c) => c.day)).size;
    if (top >= 2) out.push({ kind: "steps", text: `${name} reached the last step on ${top} days lately. When that keeps happening, more of the same rarely helps: pick the one slip that matters most and work on that alone.` });
  }
  if (input.slips7 >= 6 && input.slips7 > 3 * Math.max(1, input.praise7)) {
    out.push({ kind: "ratio", text: `This week: ${input.slips7} slips logged, and stars given by hand ${input.praise7 === 0 ? "not once" : input.praise7 === 1 ? "once" : `${input.praise7} times`}. Catching ${name} doing it right, out loud, belongs with every plan like this one.` });
  }
  return out;
}

/** What Harbor is not for, said once on the phone. */
export const NOT_FOR = "Harbor is an organizer. If someone is getting hurt, or there is running away, stealing or fire-setting that keeps happening, a plan on a wall is not enough: talk to your child's doctor.";
