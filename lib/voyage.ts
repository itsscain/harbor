// The voyage: a kid's rank, which only ever goes up, and the pace of the star store.
//
// WHAT IT IS. Everything a kid finishes moves their boat a little further along one long voyage,
// counted in sea miles: a routine step is 1 mile, a chore 2, a lesson 1, a grown-up's praise 3,
// a good day 5, a full week 10. Twelve ranks stand along the way, Deckhand to Keeper of the
// Light. Stars stay the money: they're spent in the store and a slip can cost some. Miles are
// never spent and nothing takes them away, so a hard day can't undo what a kid has already done.
// (Un-ticking a step takes its own mile back, because then it wasn't done.)
//
// WHAT IT'S BUILT ON, and how sure that is. Say no more than this anywhere: never "proven",
// never that it treats or fixes anything. Harbor is an organizer.
//  · A reward that comes at once, often, and by a rule a kid can predict is the best-supported
//    part. It's the core of the token systems used in behavioral parent training, and kids with
//    ADHD pick a small reward now over a bigger one later more strongly than other kids do. So
//    every single tick moves the meter, and the rules are the same every day.
//  · Progress you can see toward a goal that's getting close makes people work harder for it (the
//    "goal gradient": Hull 1932; Kivetz, Urminsky & Zheng 2006), and a head start makes a goal
//    more likely to be finished (Nunes & Drèze 2006). Those are studies of adults and loyalty
//    cards, not of children's routines: reasonable, not tested here. It's why the first ranks
//    come fast, and why a kid always sees how far the next one is.
//  · Praise for what a kid DID holds up better than praise for what they ARE (Mueller & Dweck
//    1998), and saying the good thing at once is the most-used tool in parent training. So every
//    rank line names what was done, and a grown-up's "caught you doing it right" is worth the
//    most miles of anything a kid can earn in a minute.
//  · A goal with slack in it ("five days this week") is kept up longer than an all-or-nothing
//    one (Sharif & Shu 2017, adults). So the week's goal has rest days built in.
//  · A ladder of ranks that bring privileges ("level systems") is common in classrooms and
//    programs; the evidence for the ladder itself is thin. The ranks, the mile values and the
//    distances are Harbor's own choices.
//
// WHAT IT LEAVES OUT ON PURPOSE:
//  · Nobody is ranked against a sibling (lib/kiosk/crew.ts says why).
//  · Nothing is ever lost. Fear of losing a streak or a rank works by worry, and worry is a poor
//    teacher for a kid who slips often.
//  · No prizes by chance. A reward that may or may not come is how a slot machine works, ADHD
//    goes with more trouble with gambling later in life, and with several kids at one wall "she
//    got one and I didn't" is a fight. Every reward here follows a rule that's the same for all.
//  · No "Harbor is watching". Children who know they're being watched do the task and like it
//    less afterwards (Lepper & Greene 1975). Harbor notices what went right, says so, and tells
//    the grown-ups, whose praise is worth more than any star.
//
// The database counts the same miles (reward_miles / kid_miles, migration 0103): change the
// values here and there together. `node scripts/check-voyage.mjs` holds them to each other.

export type RankKey = "deckhand" | "sailor" | "lookout" | "navigator" | "bosun" | "mate" | "skipper" | "captain" | "commodore" | "admiral" | "harbormaster" | "keeper";

export type Rank = {
  key: RankKey;
  name: string;
  /** Sea miles it takes to get here. */
  at: number;
  /** Said once, when they get there: what they did, never what they are. No name in it (the
   *  recorded voice has none), and every one is a line in the voice library (lib/kiosk/coach.ts). */
  said: string;
};

/** The ladder. The first ranks come fast (a day or two, then a week), the last take months. */
export const RANKS: Rank[] = [
  { key: "deckhand", name: "Deckhand", at: 0, said: "Welcome aboard. Every step you finish is a mile." },
  { key: "sailor", name: "Sailor", at: 20, said: "Twenty miles. You're a Sailor now." },
  { key: "lookout", name: "Lookout", at: 60, said: "Sixty miles. You kept showing up. You're a Lookout now." },
  { key: "navigator", name: "Navigator", at: 130, said: "You found your way through a lot of days. You're a Navigator now." },
  { key: "bosun", name: "Bosun", at: 230, said: "You did the work when it wasn't fun. You're a Bosun now." },
  { key: "mate", name: "First Mate", at: 370, said: "People can count on you. You're First Mate now." },
  { key: "skipper", name: "Skipper", at: 560, said: "You run your own day. You're a Skipper now." },
  { key: "captain", name: "Captain", at: 800, said: "Eight hundred miles, one step at a time. You're a Captain now." },
  { key: "commodore", name: "Commodore", at: 1100, said: "You kept going for months. You're a Commodore now." },
  { key: "admiral", name: "Admiral", at: 1500, said: "Fifteen hundred miles. You're an Admiral now." },
  { key: "harbormaster", name: "Harbor Master", at: 2000, said: "Two thousand miles. You're the Harbor Master now." },
  { key: "keeper", name: "Keeper of the Light", at: 2700, said: "You made it all the way. You keep the light now." },
];

/** What things are worth, in sea miles. The database's reward_miles() says the same. */
export const MILES = { step: 1, chore: 2, learn: 1, other: 1, praise: 3, goodDay: 5, week: 10 } as const;

/** Past the last rank the voyage goes on: a light for every this many miles. */
export const LIGHT_EVERY = 500;

/** The miles one star record is worth. A copy of the database's reward_miles(), for the wall's
 *  unsent ticks and for the checks. */
export function rowMiles(r: { delta: number; step_id?: string | null; chore_id?: string | null; store_item_id?: string | null; reason?: string | null }): number {
  if (r.delta < 0 || r.store_item_id) return 0;
  if (r.step_id) return MILES.step;
  if (r.chore_id) return MILES.chore;
  if (r.delta === 0) return 0;
  if (r.reason === "week") return MILES.week;
  if (r.reason === "good_day") return MILES.goodDay;
  if ((r.reason ?? "").startsWith("adjust:")) return MILES.praise;
  if (r.reason === "learn") return MILES.learn;
  return MILES.other;
}

export type Standing = {
  miles: number;
  /** Where they are on the ladder (0 = Deckhand). */
  index: number;
  rank: Rank;
  /** The next rank, or null at the top. */
  next: Rank | null;
  /** Miles still to go to the next rank (past the top: to the next light). */
  left: number;
  /** How far along this stretch they are, 0..1. */
  share: number;
  /** Past the top: how many lights they've added. */
  lights: number;
};

export function standing(milesRaw: number): Standing {
  const miles = Math.max(0, Math.floor(Number.isFinite(milesRaw) ? milesRaw : 0));
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) if (miles >= RANKS[i].at) index = i;
  const rank = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  if (next) {
    const span = next.at - rank.at;
    return { miles, index, rank, next, left: next.at - miles, share: (miles - rank.at) / span, lights: 0 };
  }
  const past = miles - rank.at;
  return { miles, index, rank, next: null, left: LIGHT_EVERY - (past % LIGHT_EVERY), share: (past % LIGHT_EVERY) / LIGHT_EVERY, lights: Math.floor(past / LIGHT_EVERY) };
}

/** "81 miles to Bosun" · "1 mile to Sailor" · at the top: "120 miles to the next light". */
export function toNextWords(s: Standing): string {
  const n = `${s.left} ${s.left === 1 ? "mile" : "miles"}`;
  return s.next ? `${n} to ${s.next.name}` : `${n} to the next light`;
}

// ── The family's choices ────────────────────────────────────────────────────────────────────
// households.settings.voyage = { on, perks: { <rank>: "what it brings" }, week: { on, days, stars } }

export type WeekGoal = { on: boolean; /** Good days in a Monday-to-Sunday week that make a full week (3..7). */ days: number; /** Stars a full week brings; null = five finished steps' worth in this house. */ stars: number | null };
export type VoyageSettings = { on: boolean; perks: Partial<Record<RankKey, string>>; week: WeekGoal };

export const WEEK_DAYS_DEFAULT = 5;
export const PERK_MAX = 60;

export function readVoyage(settings: unknown): VoyageSettings {
  const v = ((settings ?? {}) as Record<string, unknown>).voyage as Record<string, unknown> | undefined;
  const perks: Partial<Record<RankKey, string>> = {};
  const raw = (v?.perks ?? {}) as Record<string, unknown>;
  for (const r of RANKS) {
    const p = raw[r.key];
    if (typeof p === "string" && p.trim()) perks[r.key] = p.trim().slice(0, PERK_MAX);
  }
  const w = (v?.week ?? {}) as Record<string, unknown>;
  const days = Math.round(Number(w.days));
  const stars = Math.round(Number(w.stars));
  return {
    on: v?.on !== false,
    perks,
    week: { on: w.on !== false, days: Number.isFinite(days) && days >= 3 && days <= 7 ? days : WEEK_DAYS_DEFAULT, stars: w.stars != null && Number.isFinite(stars) && stars >= 0 && stars <= 500 ? stars : null },
  };
}

/** What a finished step is worth in this house: the middle one of the steps that earn anything
 *  (1 when none do). The wall counts it from its routines and the server from the same rows, so
 *  a full week brings every kid of a family the same stars. */
export function stepWorth(points: number[]): number {
  const earn = points.filter((p) => p > 0).sort((a, b) => a - b);
  if (!earn.length) return 1;
  return Math.max(1, Math.round(earn[Math.floor((earn.length - 1) / 2)]));
}

/** What a full week brings in a house where a finished step earns `step` stars. */
export const weekStars = (goal: WeekGoal, step: number): number => goal.stars ?? Math.max(1, Math.round(step)) * 5;

// ── The week ────────────────────────────────────────────────────────────────────────────────

/** The Monday of the week a day is in, as a day key. */
export function mondayOf(dayKey: string): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

export type WeekDay = { day: string; /** good · not (kept, under their line) · today (not kept yet) · ahead · none (nothing kept: a day with nothing due, or before they began). */ state: "good" | "not" | "today" | "ahead" | "none" };
export type WeekStanding = { days: WeekDay[]; good: number; goal: number; made: boolean; /** Days still to come this week, today included when it isn't kept yet. */ open: number; /** Can the goal still be made this week? */ reachable: boolean };

/** This week's good days, from the days Harbor has kept (day_grades: pct at or over the kid's line). */
export function weekStanding(grades: { day: string; pct: number; line: number }[], todayKey: string, goal: number): WeekStanding {
  const monday = mondayOf(todayKey);
  const by = new Map(grades.map((g) => [g.day.slice(0, 10), g]));
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(`${monday}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const day = d.toISOString().slice(0, 10);
    const g = by.get(day);
    days.push({ day, state: g ? (g.pct >= g.line ? "good" : "not") : day === todayKey ? "today" : day > todayKey ? "ahead" : "none" });
  }
  const good = days.filter((d) => d.state === "good").length;
  const open = days.filter((d) => d.state === "today" || d.state === "ahead").length;
  return { days, good, goal, made: good >= goal, open, reachable: good + open >= goal };
}

// ── The store's pace ────────────────────────────────────────────────────────────────────────
// A price means little by itself: 100 stars is a week in one house and a morning in another.
// What a kid (and the grown-up setting the price) can picture is how long it takes to earn.

/** A kid's usual day of stars: the middle one of their recent days with any earned (so one big
 *  bonus, or a day away, doesn't move it). 0 = not enough to say yet. */
export function usualDay(perDay: number[]): number {
  const days = perDay.filter((n) => n > 0).sort((a, b) => a - b);
  if (days.length < 3) return 0;
  const mid = Math.floor(days.length / 2);
  return Math.round(days.length % 2 ? days[mid] : (days[mid - 1] + days[mid]) / 2);
}

/** Days of their usual stars a price comes to (null when there's no pace to go by). */
export function daysFor(stars: number, perDay: number): number | null {
  if (!(perDay > 0) || !(stars > 0)) return null;
  return stars / perDay;
}

/** "under a day" · "about a day" · "about 4 days" · "about 2 weeks" · "about 3 months". */
export function paceWords(days: number | null): string | null {
  if (days == null) return null;
  if (days < 0.6) return "under a day";
  if (days < 1.5) return "about a day";
  if (days < 9.5) return `about ${Math.round(days)} days`;
  if (days < 45) return `about ${Math.max(2, Math.round(days / 7))} weeks`;
  return `about ${Math.max(2, Math.round(days / 30))} months`;
}

/** How a reward's price sits for a kid's pace: the sizes a store is usually built from. */
export type RewardSize = "quick" | "small" | "medium" | "big" | "long";
export const SIZE_NAME: Record<RewardSize, string> = { quick: "Quick", small: "Small", medium: "Medium", big: "Big", long: "Long haul" };
export const SIZE_HINT: Record<RewardSize, string> = {
  quick: "Earned the same day. Good for a kid who needs a win close by.",
  small: "A few days of steady work.",
  medium: "About a week or two.",
  big: "Most of a month.",
  long: "Months: a goal to save toward.",
};
export function rewardSize(days: number | null): RewardSize | null {
  if (days == null) return null;
  if (days < 1.5) return "quick";
  if (days < 5.5) return "small";
  if (days < 16) return "medium";
  if (days < 45) return "big";
  return "long";
}

/** A fair price for something that should take about this many of their usual days, rounded to
 *  a number a kid can say. */
export function priceFor(days: number, perDay: number): number {
  const raw = Math.max(1, days * Math.max(1, perDay));
  const step = raw < 40 ? 5 : raw < 200 ? 10 : raw < 600 ? 25 : raw < 2000 ? 50 : 100;
  return Math.max(step, Math.round(raw / step) * step);
}
