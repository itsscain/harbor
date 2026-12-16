#!/usr/bin/env node
// Checks the rules behind the voyage (lib/voyage.ts) and what leans on them:
//   node scripts/check-voyage.mjs
// 1. The ladder: ranks in order, where a kid stands at every edge, what's left, past the top.
// 2. Miles: what a star record is worth, held against the database's own reward_miles()
//    (supabase/migrations/0103_voyage.sql), so a wall, a phone and the pulse count alike.
// 3. The week's goal, a kid's usual day, what a price means in days, a fair price.
// 4. The family's settings read back safely, whatever is stored.
// 5. A new rank is said once (lib/kiosk/rankSeen.ts).
// 6. Every spoken line is in the coach's list (so it's recorded), and no line names a kid.
// 7. Notifications: good news waits for the evening summary only when chosen, and nothing
//    that needs a grown-up ever waits (lib/notifications/prefs.ts).

import { createJiti } from "jiti";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://localhost";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= "anon";
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const V = await jiti.import(pathToFileURL(ROOT + "/lib/voyage.ts").href);
const S = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/rankSeen.ts").href);
const C = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/coach.ts").href);
const P = await jiti.import(pathToFileURL(ROOT + "/lib/notifications/prefs.ts").href);

let fails = 0;
let passes = 0;
const eq = (name, got, want) => {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g === w) passes++;
  else {
    fails++;
    console.log(`FAIL ${name}\n     got  ${g}\n     want ${w}`);
  }
};
const ok = (name, cond) => eq(name, !!cond, true);

// ── 1. The ladder ──────────────────────────────────────────────────────────────────────────
const R = V.RANKS;
ok("twelve ranks", R.length === 12);
eq("the first rank starts at 0", R[0].at, 0);
ok("ranks get further apart", R.every((r, i) => i === 0 || r.at > R[i - 1].at) && R.every((r, i) => i < 2 || r.at - R[i - 1].at >= R[i - 1].at - R[i - 2].at));
ok("rank keys are unique", new Set(R.map((r) => r.key)).size === R.length);
ok("rank names are unique", new Set(R.map((r) => r.name)).size === R.length);
// (The first ranks come fast: at about a dozen miles a day, the second within two days and the
//  third within a week.)
ok("the second rank is a day or two away", R[1].at <= 30);
ok("the third is within a week", R[2].at <= 90);
for (let i = 0; i < R.length; i++) {
  const at = V.standing(R[i].at);
  eq(`at ${R[i].at} miles: ${R[i].name}`, at.index, i);
  if (i > 0) eq(`one mile short of ${R[i].name}`, [V.standing(R[i].at - 1).index, V.standing(R[i].at - 1).left], [i - 1, 1]);
  if (i < R.length - 1) eq(`${R[i].name}: the whole stretch is left`, [at.left, at.share, at.next.key], [R[i + 1].at - R[i].at, 0, R[i + 1].key]);
}
{
  let last = -1;
  let fine = true;
  for (let m = 0; m <= 4200; m++) {
    const s = V.standing(m);
    if (s.index < last || s.share < 0 || s.share >= 1 || s.left < 1 || s.miles !== m) fine = false;
    last = s.index;
  }
  ok("more miles is never a lower rank, and there's always something left to sail", fine);
}
eq("junk miles are none", [V.standing(-5).miles, V.standing(NaN).miles, V.standing(12.9).miles], [0, 0, 12]);
const top = R[R.length - 1];
eq("past the top: a light every 500 miles", [V.standing(top.at).lights, V.standing(top.at + 499).lights, V.standing(top.at + 500).lights, V.standing(top.at + 1250).lights, V.standing(top.at + 1250).left], [0, 0, 1, 2, 250]);
eq("past the top there's no next rank", V.standing(top.at + 10).next, null);
eq("words: to the next rank", V.toNextWords(V.standing(153)), "77 miles to Bosun");
eq("words: one mile", V.toNextWords(V.standing(19)), "1 mile to Sailor");
eq("words: past the top", V.toNextWords(V.standing(top.at + 380)), "120 miles to the next light");

// ── 2. Miles ───────────────────────────────────────────────────────────────────────────────
const row = (o) => V.rowMiles({ delta: 0, step_id: null, chore_id: null, store_item_id: null, reason: null, ...o });
eq("a step", row({ delta: 5, step_id: "s", reason: "step" }), 1);
eq("a step that earns no stars still counts", row({ delta: 0, step_id: "s", reason: "step" }), 1);
eq("a chore", row({ delta: 5, chore_id: "c", reason: "chore" }), 2);
eq("a lesson", row({ delta: 2, reason: "learn" }), 1);
eq("a grown-up's praise", row({ delta: 1, reason: "adjust:Helped out" }), 3);
eq("a good day", row({ delta: 12, reason: "good_day" }), 5);
eq("a full week", row({ delta: 25, reason: "week" }), 10);
eq("anything else earned", row({ delta: 3, reason: "slip_back" }), 1);
eq("something bought", row({ delta: -100, store_item_id: "x", reason: "2 Hours" }), 0);
eq("stars taken by a grown-up", row({ delta: -5, reason: "adjust:Grounded" }), 0);
eq("a slip's cost", row({ delta: -3, reason: "slip" }), 0);
eq("nothing at all", row({ delta: 0 }), 0);
// The database says the same (the CASE in reward_miles, in order).
{
  const sql = readFileSync(ROOT + "/supabase/migrations/0103_voyage.sql", "utf8");
  const fn = sql.slice(sql.indexOf("function public.reward_miles"), sql.indexOf("function public.kid_miles"));
  const nums = [...fn.matchAll(/\b(?:then|else)\s+(\d+)/g)].map((m) => Number(m[1]));
  eq("reward_miles() in the migration matches lib/voyage.ts", nums, [0, V.MILES.step, V.MILES.chore, 0, V.MILES.week, V.MILES.goodDay, V.MILES.praise, V.MILES.other]);
  ok("a lesson is worth what 'anything else' is (the database has one branch for both)", V.MILES.learn === V.MILES.other);
}

// ── 3. The week, the pace, a price ─────────────────────────────────────────────────────────
eq("Monday of a Wednesday", V.mondayOf("2026-12-16"), "2026-12-14");
eq("Monday of a Monday", V.mondayOf("2026-12-14"), "2026-12-14");
eq("Monday of a Sunday", V.mondayOf("2026-12-20"), "2026-12-14");
eq("Monday across a year", V.mondayOf("2027-01-02"), "2026-12-28");
{
  const g = (day, pct, line = 70) => ({ day, pct, line });
  const w = V.weekStanding([g("2026-12-14", 90), g("2026-12-15", 60), g("2026-12-13", 100)], "2026-12-16", 5);
  eq("the week: what each day is", w.days.map((d) => d.state), ["good", "not", "today", "ahead", "ahead", "ahead", "ahead"]);
  eq("the week: one good day, five still open, the goal within reach", [w.good, w.open, w.made, w.reachable], [1, 5, false, true]);
  const late = V.weekStanding([g("2026-12-14", 50), g("2026-12-15", 50), g("2026-12-16", 50), g("2026-12-17", 90)], "2026-12-18", 5);
  eq("the week: out of reach is said, not hidden", [late.good, late.open, late.reachable], [1, 3, false]);
  const made = V.weekStanding(["14", "15", "16", "17", "18"].map((d) => g(`2026-12-${d}`, 80)), "2026-12-18", 5);
  eq("the week: made", [made.good, made.made], [5, true]);
  const line = V.weekStanding([g("2026-12-14", 80, 80), g("2026-12-15", 79, 80)], "2026-12-15", 5);
  eq("a good day is at or over the kid's own line", line.days.slice(0, 2).map((d) => d.state), ["good", "not"]);
  const gap = V.weekStanding([g("2026-12-16", 90)], "2026-12-17", 5);
  eq("a day nothing was kept for is just a day", gap.days.slice(0, 4).map((d) => d.state), ["none", "none", "good", "today"]);
}
eq("usual day: the middle one", V.usualDay([40, 114, 52, 0, 38, 45]), 45);
eq("usual day: one big bonus doesn't move it", V.usualDay([50, 50, 50, 900]), 50);
eq("usual day: too few days to say", V.usualDay([60, 70]), 0);
eq("days for a price", [V.daysFor(250, 50), V.daysFor(250, 0), V.daysFor(0, 50)], [5, null, null]);
eq("pace words", [0.3, 1, 1.4, 4.2, 9, 12, 30, 44, 75, 400].map((d) => V.paceWords(d)), ["under a day", "about a day", "about a day", "about 4 days", "about 9 days", "about 2 weeks", "about 4 weeks", "about 6 weeks", "about 3 months", "about 13 months"]);
eq("no pace, no words", V.paceWords(null), null);
eq("sizes", [0.5, 3, 9, 25, 75].map((d) => V.rewardSize(d)), ["quick", "small", "medium", "big", "long"]);
eq("a fair price is a number a kid can say", [V.priceFor(1, 50), V.priceFor(3, 50), V.priceFor(9, 50), V.priceFor(25, 50), V.priceFor(75, 50), V.priceFor(3, 8)], [50, 150, 450, 1250, 3800, 25]);
{
  let fine = true;
  for (const pace of [3, 8, 20, 55, 120]) for (const [a, b] of [[1, 3], [3, 9], [9, 25], [25, 75]]) if (V.priceFor(a, pace) >= V.priceFor(b, pace)) fine = false;
  ok("a bigger reward always costs more, at any pace", fine);
  let lands = true;
  for (const pace of [8, 20, 55, 120]) for (const [days, size] of [[1, "quick"], [3, "small"], [9, "medium"], [25, "big"], [75, "long"]]) if (V.rewardSize(V.daysFor(V.priceFor(days, pace), pace)) !== size) lands = false;
  ok("a price set by size reads back as that size", lands);
}
eq("what a step is worth: the middle of the ones that earn", [V.stepWorth([5, 5, 0, 0, 10, 5]), V.stepWorth([0, 0]), V.stepWorth([]), V.stepWorth([1, 1, 3])], [5, 1, 1, 1]);
eq("a full week brings five steps' worth, or the family's own number", [V.weekStars({ on: true, days: 5, stars: null }, 5), V.weekStars({ on: true, days: 5, stars: 40 }, 5), V.weekStars({ on: true, days: 5, stars: 0 }, 5)], [25, 40, 0]);

// ── 4. The family's settings ───────────────────────────────────────────────────────────────
eq("nothing stored: ranks on, five-day week, no perks", V.readVoyage(null), { on: true, perks: {}, week: { on: true, days: 5, stars: null } });
eq("junk is read as the defaults", V.readVoyage({ voyage: { on: "no", perks: "x", week: { days: 99, stars: -4 } } }), { on: true, perks: {}, week: { on: true, days: 5, stars: null } });
{
  const v = V.readVoyage({ voyage: { on: false, perks: { navigator: "  Pick Friday's movie  ", nobody: "x", bosun: "", mate: "y".repeat(200) }, week: { on: false, days: 4, stars: 30 } } });
  eq("stored choices are kept", [v.on, v.perks.navigator, v.perks.bosun, v.perks.mate.length, Object.keys(v.perks).length, v.week], [false, "Pick Friday's movie", undefined, V.PERK_MAX, 2, { on: false, days: 4, stars: 30 }]);
}

// ── 5. A new rank is said once ─────────────────────────────────────────────────────────────
{
  const first = S.rankChanges({}, { a: 3, b: 0 });
  eq("the first look only notes where everyone is", [first.news, first.next], [[], { a: 3, b: 0 }]);
  const up = S.rankChanges(first.next, { a: 4, b: 0 });
  eq("a rank up is news", up.news, [{ childId: "a", from: 3, to: 4 }]);
  eq("…and not news twice", S.rankChanges(up.next, { a: 4, b: 0 }).news, []);
  const down = S.rankChanges(up.next, { a: 3, b: 0 });
  eq("a step un-ticked is just noted", [down.news, down.next.a], [[], 3]);
  eq("back up again is said again (it was earned again)", S.rankChanges(down.next, { a: 4 }).news.length, 1);
  eq("a kid who isn't in the list keeps their place", S.rankChanges({ a: 2, gone: 5 }, { a: 2 }).next, { a: 2, gone: 5 });
}

// ── 6. What's said ─────────────────────────────────────────────────────────────────────────
{
  const lines = new Set(C.COACH_LINES);
  ok("every rank's line is one the coach has (so it's recorded)", R.every((r) => lines.has(r.said)));
  ok("the page's and the moment's lines are too", [C.VOYAGE_OPEN, C.RANK_UP, C.WEEK_MADE].every((l) => lines.has(l)));
  const bad = C.VOYAGE_LINES.filter((l) => /\{|\}|[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(l) || l.length > 90 || /\d{3,}/.test(l));
  eq("no line has a name to fill in, an emoji, a long number or more than a breath", bad, []);
  ok("a rank line names what they did, and the rank", R.slice(1).every((r) => r.said.includes(r.name.replace("Keeper of the Light", "light"))));
}

// ── 7. Notifications ───────────────────────────────────────────────────────────────────────
{
  const base = P.mergePrefs(null);
  eq("the evening summary is off until chosen", base.summary, { enabled: false, at: "19:30" });
  const on = P.mergePrefs({ summary: { enabled: true, at: "20:15" } });
  eq("…and kept once chosen", on.summary, { enabled: true, at: "20:15" });
  eq("a bad time falls back", P.mergePrefs({ summary: { enabled: true, at: "8pm" } }).summary.at, "19:30");
  const tz = "America/New_York";
  eq("good news waits for the summary", [P.decide(on, "moments", tz), P.decide(on, "learning", tz)], ["record", "record"]);
  eq("…and comes at once when the summary is off", [P.decide(base, "moments", tz), P.decide(base, "learning", tz)], ["push", "push"]);
  const needs = ["distress", "approvals", "grownups", "slips", "medication", "events", "routines"];
  eq("nothing that needs a grown-up ever waits", needs.map((c) => P.decide(on, c, tz)), needs.map(() => "push"));
  eq("switched off is still off", P.decide({ ...on, categories: { ...on.categories, moments: false } }, "moments", tz), "skip");
  ok("every kind says how long it's news", P.CATEGORY_ORDER.every((c) => P.CATEGORY_TTL[c] >= 15 * 60 && P.CATEGORY_TTL[c] <= 24 * 60 * 60));
  ok("stuck on a step is news for minutes, a new rank for hours", P.CATEGORY_TTL.routines < P.CATEGORY_TTL.approvals && P.CATEGORY_TTL.approvals < P.CATEGORY_TTL.moments);
  eq("how hard to wake the phone", [1, 2, 3, 4, 5].map(P.urgencyOf), ["high", "normal", "normal", "low", "low"]);
  ok("only good-news kinds can wait", P.SUMMARY_KINDS.every((c) => P.CATEGORY_TIER[c] >= 3) && !P.SUMMARY_KINDS.some((c) => needs.includes(c)));
}

if (fails) {
  console.log(`\n${fails} failed, ${passes} passed`);
  process.exit(1);
}
console.log(`All good: ${passes} checks on the voyage`);
