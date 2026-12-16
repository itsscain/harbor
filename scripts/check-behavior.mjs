#!/usr/bin/env node
// Checks the day's score (lib/grade.ts), what a slip sets off (lib/discipline.ts) and a kid's
// school color chart (lib/color-chart.ts): what comes due, how a day is scored, a kid's own line,
// what the day is called, the family's plan made safe, the three starting plans, every sentence
// a kid or a grown-up is shown, the colors that mean something, and a week of school colors.
//   node scripts/check-behavior.mjs
// (The issuing itself is in the database, 0101; it is tested there with rolled-back blocks.)

import { createJiti } from "jiti";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const G = await jiti.import(pathToFileURL(ROOT + "/lib/grade.ts").href);
const D = await jiti.import(pathToFileURL(ROOT + "/lib/discipline.ts").href);
const S = await jiti.import(pathToFileURL(ROOT + "/lib/slips.ts").href);
const A = await jiti.import(pathToFileURL(ROOT + "/components/kiosk/learn/art/index.ts").href);
const K = await jiti.import(pathToFileURL(ROOT + "/lib/color-chart.ts").href);
const SIG = await jiti.import(pathToFileURL(ROOT + "/lib/signal-colors.ts").href);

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

const TZ = "America/New_York";
const TODAY = "2026-12-15";
// (EST = UTC-5.)
const at = (hhmm, day = TODAY) => new Date(Date.parse(`${day}T${hhmm}:00-05:00`)).toISOString();
const slip = (hhmm, o = {}) => ({ happened_at: at(hhmm), fixed_at: o.fixed ? at(o.fixed) : null, fix: "fix" in o ? o.fix : "Take it to the sink.", level: o.level ?? 1 });
const min = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const grade = (o) => G.gradeDay({ done: 0, missed: 0, slips: [], nowMin: min("16:00"), closing: false, tz: TZ, behavior: true, ...o });

// ── 1. What came due ────────────────────────────────────────────────────────────────────────
{
  const rows = [
    { state: "done", done: 6, total: 6 },
    { state: "earlier", done: 2, total: 5 },
    { state: "now", done: 1, total: 4 },
    { state: "later", done: 0, total: 6 },
    { state: "anytime", done: 1, total: 3 },
  ];
  const chores = [{ done: true }, { done: false }];
  eq("done counts; a routine whose time has passed holds what's left", G.countDay(rows, chores, false), { done: 11, missed: 3 });
  eq("an open routine and one that hasn't opened hold nothing against anyone", G.countDay([{ state: "now", done: 0, total: 4 }, { state: "later", done: 0, total: 6 }], [], false), { done: 0, missed: 0 });
  eq("at the evening check, things with no time of day come due", G.countDay(rows, chores, true), { done: 11, missed: 6 });
  eq("catching up later counts in full", G.countDay([{ state: "done", done: 5, total: 5 }], [], true), { done: 5, missed: 0 });
  eq("more ticks than steps never counts twice", G.countDay([{ state: "done", done: 9, total: 6 }], [], false).done, 6);
}

// ── 2. A day, scored ────────────────────────────────────────────────────────────────────────
eq("before anything has come due there is no score", grade({ nowMin: min("07:30") }).pct, null);
eq("doing alone, in the morning", [grade({ done: 3, missed: 1, nowMin: min("08:30") }).pct, grade({ done: 3, missed: 1, nowMin: min("08:30") }).behavior], [75, null]);
{
  const g = grade({ done: 9, missed: 0, nowMin: min("16:00") });
  eq("a clean morning counts once it's behind us; the afternoon we're in doesn't yet", [g.parts, g.clean, g.behavior, g.pct], [1, 1, 100, 100]);
  eq("the parts of the day", g.partList.map((p) => [p.key, p.when, p.counted]), [["morning", "over", true], ["afternoon", "now", false], ["evening", "ahead", false]]);
}
{
  const g = grade({ done: 9, missed: 0, slips: [slip("15:40", { level: 2 })] });
  eq("a slip counts in its part at once: a broken rule takes half", [g.parts, g.clean, g.behavior, g.pct], [2, 1.5, 75, 90]);
  const fixed = grade({ done: 9, missed: 0, slips: [slip("15:40", { level: 2, fixed: "15:50" })] });
  eq("made right, half of that comes back", [fixed.clean, fixed.behavior, fixed.pct], [1.8, 88, 95]);
}
eq("a small slip takes a third of its part", grade({ slips: [slip("09:00")] }).behavior, 67);
eq("…and a sixth once it's made right", grade({ slips: [slip("09:00", { fixed: "09:10" })] }).behavior, 83);
eq("a serious one takes the whole part", grade({ slips: [slip("09:00", { level: 3 })] }).behavior, 0);
eq("a part can't go below nothing, however many", grade({ slips: [slip("09:00"), slip("09:30"), slip("10:00"), slip("11:00"), slip("11:30")] }).behavior, 0);
{
  // A rough morning, then a clean afternoon and evening: the day comes back.
  const morning = [slip("07:10", { level: 2 }), slip("07:40", { level: 2 })];
  eq("a bad morning, seen at 4 PM", grade({ done: 8, missed: 2, slips: morning }).pct, 48);
  eq("…at 6 PM the clean afternoon counts", grade({ done: 8, missed: 2, slips: morning, nowMin: min("18:00") }).pct, 68);
  eq("…and at the evening check the evening does too", grade({ done: 10, missed: 2, slips: morning, nowMin: min("19:30"), closing: true }).pct, 77);
}
eq("60% doing, 40% how it went", grade({ done: 5, missed: 5, nowMin: min("13:00") }).pct, 70);
eq("a family that isn't using slips: doing alone", [grade({ done: 5, missed: 5, behavior: false }).pct, grade({ done: 5, missed: 5, behavior: false }).parts], [50, 0]);
eq("how it went alone, on a day with nothing due", grade({ nowMin: min("13:00") }).pct, 100);
{
  const g = grade({ done: 4, missed: 0, slips: [slip("09:00", { level: 3, fixed: "09:20" }), slip("15:00", { fix: null })] });
  eq("counts", [g.slips, g.fixed, g.serious, g.done, g.due], [2, 1, "fixed", 4, 4]);
  eq("a slip with nothing to fix isn't left open", g.partList[1].open, 0);
  eq("a serious one left open", grade({ slips: [slip("09:00", { level: 3 })] }).serious, "open");
  eq("no serious slip", grade({ slips: [slip("09:00")] }).serious, "none");
}
ok("a slip late in the evening belongs to the evening of the family's day", grade({ slips: [slip("23:30")], nowMin: min("23:40") }).partList[2].slips === 1);
ok("the score is never outside 0…100", [grade({ done: 0, missed: 9, slips: [slip("09:00", { level: 3 }), slip("13:00", { level: 3 }), slip("18:00", { level: 3 })], nowMin: min("21:00") }).pct, grade({ done: 9, nowMin: min("21:00") }).pct].every((p) => p >= 0 && p <= 100));
ok("the halves add up to the whole", Math.abs(G.DOING_SHARE - 0.6) < 1e-9 && G.SLIP_TAKES[1] < G.SLIP_TAKES[2] && G.SLIP_TAKES[2] < G.SLIP_TAKES[3] && G.SLIP_TAKES[3] === 1);

// ── 3. The line, and the day's name ─────────────────────────────────────────────────────────
eq("a great day starts halfway from the line to 100", [G.greatLine(70), G.greatLine(80), G.greatLine(90), G.greatLine(50)], [85, 90, 95, 75]);
eq("what the day is called", [92, 85, 84, 70, 69, 60, 59].map((pct) => G.levelOf({ pct, serious: "none" }, 70)), ["great", "great", "good", "good", "close", "close", null]);
eq("no score, no name", G.levelOf({ pct: null, serious: "none" }, 70), null);
eq("a serious slip left open is never a good day", [95, 72, 61].map((pct) => G.levelOf({ pct, serious: "open" }, 70)), ["close", "close", "close"]);
eq("…and one made right is never a great one", [95, 72].map((pct) => G.levelOf({ pct, serious: "fixed" }, 70)), ["good", "good"]);
{
  const row = (day, pct, line = 70) => ({ child_id: "a", day, pct, doing: pct, behavior: 100, done: 1, due: 1, clean: 1, parts: 1, slips: 0, fixed: 0, line, level: null, stars: 0, final: true });
  const days = (pcts, line) => pcts.map((p, i) => row(S.addDays(TODAY, -(pcts.length - i)), p, line));
  eq("until five days are kept, the line is 70", [G.lineFor({}, [], "a", TODAY), G.lineFor({}, days([40, 40, 40, 40]), "a", TODAY)], [70, 70]);
  eq("then it's a little under their own usual day", [G.lineFor({}, days([80, 82, 78, 84, 81]), "a", TODAY), G.lineFor({}, days([58, 62, 60, 64, 61]), "a", TODAY)], [75, 55]);
  eq("never under 50 or over 90", [G.lineFor({}, days([20, 30, 25, 20, 30]), "a", TODAY), G.lineFor({}, days([100, 100, 100, 100, 100]), "a", TODAY)], [50, 90]);
  eq("today, and a sibling's days, don't count", G.lineFor({}, [...days([40, 40, 40, 40]), row(TODAY, 100), { ...row(S.addDays(TODAY, -1), 100), child_id: "b" }], "a", TODAY), 70);
  eq("a line a grown-up set wins", [G.lineFor({ scoreLine: 80 }, days([40, 40, 40, 40, 40]), "a", TODAY), G.setLine({ scoreLine: 83 }), G.setLine({ scoreLine: 200 }), G.setLine({}), G.setLine({ scoreLine: "x" })], [80, 85, 90, null, null]);
  eq("too few days to say whether a set line should move", G.lineHint(days([90, 90, 90]), "a", TODAY, 70), null);
  eq("met four days in five: up one step", G.lineHint(days([80, 85, 90, 75, 88, 60, 92, 81], 70), "a", TODAY, 70), { to: 75, why: "up", met: 7, of: 8 });
  eq("missed more often than met: ease it, never by a jump", G.lineHint(days([50, 55, 82, 48, 60, 52, 58], 80), "a", TODAY, 80), { to: 70, why: "ease", met: 1, of: 7 });
  eq("met about two days in three: leave it", G.lineHint(days([80, 60, 75, 72, 65, 90, 71], 70), "a", TODAY, 70), null);
  eq("it never goes over the top", G.lineHint(days([95, 95, 95, 95, 95, 95, 95], 90), "a", TODAY, 90), null);
}

// ── 4. The family's choices ─────────────────────────────────────────────────────────────────
eq("untouched", G.readScore(null), { on: null, good: 2, great: 3, number: true });
eq("a great day never gives less than a good one", G.readScore({ score: { on: true, good: 10, great: 4, number: false } }), { on: true, good: 10, great: 10, number: false });
eq("junk is held", G.readScore({ score: { on: "yes", good: -4, great: 900 } }), { on: null, good: 0, great: 50, number: true });
eq("on while slips are in use, unless a grown-up said otherwise", [G.scoreOn(G.readScore({}), true), G.scoreOn(G.readScore({}), false), G.scoreOn(G.readScore({ score: { on: false } }), true), G.scoreOn(G.readScore({ score: { on: true } }), false)], [true, false, false, true]);
{
  const set = G.readScore({ score: { on: true, good: 10, great: 15 } });
  eq("the stars a day gives", ["great", "good", "close", null].map((l) => G.starsFor(l, set)), [15, 10, 0, 0]);
  const s = G.kidScore(grade({ done: 6, missed: 4, nowMin: min("13:00") }), 70, set, false);
  eq("under the line: how far to go, and nothing called a failure", [s.grade.pct, s.level, s.toGo, s.stars, G.scoreWords(s)], [76, "good", 0, 10, { head: "A good day", sub: "Over your line. 9 more makes it a great day." }]);
  const low = G.kidScore(grade({ done: 2, missed: 8, nowMin: min("13:00") }), 70, set, false);
  eq("well under", [low.grade.pct, low.level, low.toGo, G.scoreWords(low)], [52, null, 18, { head: "Keep going", sub: "18 points to a good day." }]);
  eq("under, once the day is settled: tomorrow", G.scoreWords(G.kidScore(grade({ done: 2, missed: 8, nowMin: min("20:00"), closing: true }), 70, set, true)).sub, "Tomorrow starts fresh.");
  eq("nothing yet", G.scoreWords(G.kidScore(grade({ nowMin: min("07:00") }), 70, set, false)), { head: "No score yet", sub: "It starts with your first step." });
  eq("a serious one left open says what to do", G.scoreWords(G.kidScore(grade({ done: 9, slips: [slip("09:00", { level: 3 })] }), 70, set, false)).sub, "Make the serious one right. Then it can be a good day.");
  eq("the halves, as counts", [G.scoreParts(grade({ done: 9, missed: 2 })), G.scoreParts(grade({ done: 4, slips: [slip("09:00", { fixed: "09:05" })] })).went, G.scoreParts(grade({ nowMin: min("07:00") }))], [{ doing: "9 of 11 done", went: "A clean start" }, "0.8 of 1 for how it went", { doing: null, went: null }]);
  eq("a day kept", G.gradeRow("a", TODAY, s, 10, false), { child_id: "a", day: TODAY, pct: 76, doing: 60, behavior: 100, done: 6, due: 10, clean: 1, parts: 1, slips: 0, fixed: 0, line: 70, level: "good", stars: 10, final: false });
  eq("no score, nothing kept", G.gradeRow("a", TODAY, G.kidScore(grade({ nowMin: min("07:00") }), 70, set, false), 0, false), null);
  const week = G.scoreWeek([{ child_id: "a", day: S.addDays(TODAY, -2), pct: 81, line: 75, level: "good" }, { child_id: "b", day: S.addDays(TODAY, -1), pct: 99, line: 70, level: "great" }], "a", TODAY, s, S.dayLetter, S.addDays, 4);
  eq("the week: kept days, a gap, and today as it stands", week.map((d) => [d.key.slice(8), d.pct, d.level, d.line, d.today]), [["12", null, null, 70, false], ["13", 81, "good", 75, false], ["14", null, null, 70, false], ["15", 76, "good", 70, true]]);
}
ok("nothing a kid is shown has an emoji, a letter grade or a failing word", [G.LEVEL_NAME.great, G.LEVEL_NAME.good, G.LEVEL_NAME.close, "Keep going"].every((w) => !/\p{Extended_Pictographic}/u.test(w) && !/\b(fail|bad|F)\b/i.test(w)));

// ── 5. The plan, made safe ──────────────────────────────────────────────────────────────────
eq("no plan: off, and nothing by itself", D.readPlan(null), { on: false, stars: { rule: 0, serious: 0, undone: 0 }, cap: 0, fast: 0, ladder: "off", rungs: [], serious: null, jobs: [], until: "07:00", from: 7 });
{
  const wild = D.readPlan({ discipline: { on: "true", stars: { rule: 500, serious: -3, undone: "x" }, cap: 9999, fast: 999, ladder: "always", rungs: [{ at: 5, do: "bin" }, { at: 3, do: "job" }, { at: 3, do: "ground" }, { at: 1, do: "job" }, { at: 6, do: "spank" }, { at: 7, do: "ground" }, { at: 8, do: "calm" }], serious: "jail", jobs: [{ title: " Sweep " }, { title: "sweep" }, { title: "" }, ...Array.from({ length: 12 }, (_, i) => ({ title: `Job ${i}` }))], until: "noon", from: 40 } });
  eq("junk is held", [wild.on, wild.stars, wild.cap, wild.fast, wild.ladder, wild.serious, wild.until, wild.from], [false, { rule: 50, serious: 0, undone: 0 }, 100, 120, "off", null, "07:00", 12]);
  eq("steps: three at most, in order, one per slip, only real ones", wild.rungs, [{ at: 3, do: "job" }, { at: 5, do: "bin" }, { at: 7, do: "ground" }]);
  eq("jobs: no doubles, no blanks, eight at most", [wild.jobs.length, wild.jobs[0]], [8, { title: "Sweep", icon: null }]);
}
for (const key of ["steady", "firm"]) {
  const p = D.presetPlan(key, 5);
  eq(`${key}: what's stored reads back the same`, D.readPlan({ discipline: D.planJson(p) }), p);
  ok(`${key}: small, at once, over by morning`, p.on && p.rungs.length <= 3 && p.fast > 0 && p.stars.undone <= p.stars.rule && p.stars.rule <= p.stars.serious && p.cap <= 4 * 5 && /^0\d:00$/.test(p.until) && p.from === 7 && p.jobs.length >= 3);
  eq(`${key}: recognised`, D.presetOf(p, 5), key);
}
eq("steady, sized to a house where a step earns 5", [D.presetPlan("steady", 5).stars, D.presetPlan("steady", 5).cap, D.presetPlan("steady", 5).ladder, D.presetPlan("steady", 5).serious], [{ rule: 5, serious: 10, undone: 3 }, 15, "ask", "calm"]);
eq("firm does the steps itself", [D.presetPlan("firm", 5).stars, D.presetPlan("firm", 5).ladder, D.presetPlan("firm", 5).rungs.map((r) => `${r.at}:${r.do}`).join(" ")], [{ rule: 5, serious: 15, undone: 5 }, "auto", "3:job 4:bin 6:ground"]);
eq("a house where a step earns one star", D.presetPlan("steady", 1).stars, { rule: 1, serious: 2, undone: 1 });
eq("notes only: off, and the family's jobs are kept for later", [D.presetPlan("notes", 5).on, D.presetOf(D.presetPlan("notes", 5), 5), D.presetPlan("notes", 5, { ...D.presetPlan("firm", 5), jobs: [{ title: "Rake leaves", icon: null }] }).jobs], [false, "notes", [{ title: "Rake leaves", icon: null }]]);
eq("a changed plan is the family's own", D.presetOf({ ...D.presetPlan("steady", 5), fast: 30 }, 5), "own");
eq("a family cap of none is left out (the third-of-a-day limit still holds)", "cap" in D.planJson({ ...D.presetPlan("steady", 5), cap: 0 }), false);
eq("what a step usually earns", [D.typicalStep([{ delta: 5, reason: "step" }, { delta: 6, reason: "chore" }, { delta: 100, reason: "adjust:bonus" }, { delta: -50, reason: "step" }]), D.typicalStep([]), D.typicalStep(undefined), D.typicalStep([{ delta: 1, reason: "step" }])], [6, 1, 1, 1]);
for (const j of D.JOB_STARTERS) ok(`"${j.title}" has a drawing`, j.icon && A.hasPic(j.icon));
ok("few jobs, each short", D.JOB_STARTERS.length <= D.JOBS_MOST && D.JOB_STARTERS.every((j) => j.title.length <= 40));

// ── 6. Saying it ────────────────────────────────────────────────────────────────────────────
eq("ordinals", [1, 2, 3, 4, 11, 12, 13, 21, 22].map(D.nth), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
eq("clocks", [D.clockWords("07:00"), D.clockWords("12:30"), D.clockWords("00:05"), D.minuteWords(19 * 60 + 30)], ["7:00 AM", "12:30 PM", "12:05 AM", "7:30 PM"]);
eq("ages", [D.ageOn("2017-12-15", Date.parse(at("12:00"))), D.ageOn("2017-12-16", Date.parse(at("12:00"))), D.ageOn(null, Date.now()), D.ageOn("nope", Date.now())], [9, 8, null, null]);
{
  const steady = D.presetPlan("steady", 5);
  const firm = D.presetPlan("firm", 5);
  const nine = { age: 9, hasThings: true, checkAt: 19 * 60 + 30 };
  const five = { age: 5, hasThings: true, checkAt: 18 * 60 };
  eq("the plan on a nine-year-old's screen", D.planLines(steady, nine, "kid"), [
    "A small slip: make it right. Still undone at 7:30 PM, it costs 3 stars.",
    "A broken rule costs 5 stars. Made right inside 15 minutes, half come back.",
    "A serious slip costs 10 stars and brings a calm-down break.",
    "The 3rd slip in a day: a grown-up can give a make-up job.",
    "The 5th slip in a day: a grown-up can give one of your things in the bin until 7:00 AM tomorrow.",
    "Never more than 15 stars in a day.",
  ]);
  eq("a five-year-old is shown only what applies to them", D.planLines(firm, five, "kid"), ["A small slip: make it right.", "A broken rule: make it right.", "A serious slip brings one of your things in the bin for 3 hours.", "The 4th slip in a day brings one of your things in the bin for 3 hours."]);
  eq("no birthday on file: all of it applies", D.planLines(firm, { age: null, hasThings: true, checkAt: 19 * 60 }, "grownup").length, 7);
  eq("nothing to put away: the bin becomes a make-up job", [D.stepFor(firm, "bin", { ...nine, hasThings: false }), D.stepFor(firm, "bin", { ...five, hasThings: false }), D.stepFor(firm, "calm", five), D.stepFor(firm, "ground", five), D.stepFor(firm, "ground", nine)], ["job", null, "calm", null, "ground"]);
  eq("a plan that's off says nothing", D.planLines(D.presetPlan("notes", 5), nine, "kid"), []);
  eq("the step a plan names for this many slips", [D.rungAt(steady, 3, nine), D.rungAt(steady, 4, nine), D.rungAt(steady, 3, five), D.rungAt(steady, 5, five), D.rungAt(D.presetPlan("notes", 5), 3, nine)], [{ at: 3, step: "job" }, null, null, { at: 5, step: "bin" }, null]);
  const every = [...D.planLines(steady, nine, "kid"), ...D.planLines(firm, nine, "kid"), ...D.planLines(firm, five, "kid"), ...D.planLines(firm, nine, "grownup"), ...D.PRESETS.flatMap((p) => [p.name, p.blurb]), D.NOT_FOR, ...Object.values(D.STEP_NAME)];
  ok("no emoji, no shaming, nothing promised", every.every((l) => !/\p{Extended_Pictographic}/u.test(l) && !/\b(proven|punish|bad|naughty|treat|cure)/i.test(l)));
  ok("each line fits a kid's card", [...D.planLines(steady, nine, "kid"), ...D.planLines(firm, nine, "kid")].every((l) => l.length <= 110));
}

// ── 7. What was issued ──────────────────────────────────────────────────────────────────────
{
  const c = (o) => ({ id: o.id ?? "c", child_id: "a", slip_id: "s1", kind: "stars", stars: 0, back: 0, label: "x", ref_id: null, rung: null, day: TODAY, created_at: at("09:00"), undone_at: null, ...o });
  const list = [c({ id: "1", stars: 5, label: "5 stars" }), c({ id: "2", kind: "job", label: "A make-up job: Wipe the table", rung: 3, created_at: at("09:01") }), c({ id: "3", slip_id: "s2", stars: 5, back: 3, label: "5 stars" }), c({ id: "4", slip_id: "s3", stars: 4, label: "4 stars", undone_at: at("10:00") }), c({ id: "5", child_id: "b", slip_id: "s9", stars: 9, label: "9 stars" })];
  eq("what one slip set off, stars first", D.consequencesOf(list, "s1").map((x) => x.id), ["1", "2"]);
  eq("in one line", [D.slipCostLine(list, "s1"), D.slipCostLine(list, "s2"), D.slipCostLine(list, "s3"), D.slipCostLine(list, "nope")], ["Cost 5 stars. A make-up job: Wipe the table", "Cost 5 stars. 3 came back.", null, null]);
  eq("all of it came back", D.consequenceWords(c({ stars: 1, back: 1 })), "Cost 1 star. All came back.");
  eq("a kid's day: what's still standing, with what came back taken off", [D.dayCost(list, "a", TODAY).stars, D.dayCost(list, "a", TODAY).steps.map((x) => x.label), D.dayCost(list, "a", S.addDays(TODAY, -1)).stars], [7, ["A make-up job: Wipe the table"], 0]);
  eq("what a grown-up is told", [D.issuedWords(D.consequencesOf(list, "s1")), D.issuedWords([]), D.issuedWords([c({ kind: "calm", label: "A calm-down break" })])], ["It cost 5 stars. A make-up job: Wipe the table.", null, "A calm-down break."]);
}

// ── 8. When to ease off ─────────────────────────────────────────────────────────────────────
{
  const row = (n, pct, line = 70) => ({ child_id: "a", day: S.addDays(TODAY, -n), pct, line });
  const base = { name: "Milo", childId: "a", todayKey: TODAY, plan: D.presetPlan("firm", 5), grades: [], consequences: [], slips7: 0, praise7: 0 };
  eq("nothing to say", D.easeSigns(base), []);
  eq("under the line on most days", D.easeSigns({ ...base, grades: [row(7, 50), row(6, 80), row(5, 55), row(4, 60), row(3, 75), row(2, 40), row(1, 62)] }).map((s) => s.kind), ["line"]);
  eq("under it on some days is a week like any other", D.easeSigns({ ...base, grades: [row(5, 50), row(4, 80), row(3, 85), row(2, 90), row(1, 62)] }), []);
  const top = (n) => ({ id: `t${n}`, child_id: "a", slip_id: null, kind: "ground", stars: 0, back: 0, label: "Grounded", ref_id: null, rung: 6, day: S.addDays(TODAY, -n), created_at: at("18:00"), undone_at: null });
  eq("the last step, on more than one day", D.easeSigns({ ...base, consequences: [top(1), top(3)] }).map((s) => s.kind), ["steps"]);
  eq("…once is a hard day", D.easeSigns({ ...base, consequences: [top(1)] }), []);
  eq("many slips, and stars given by hand not once", D.easeSigns({ ...base, slips7: 9, praise7: 0 }).map((s) => s.kind), ["ratio"]);
  eq("…with praise to match, nothing", D.easeSigns({ ...base, slips7: 9, praise7: 4 }), []);
  ok("the signs say to ease off, never to push harder", D.easeSigns({ ...base, slips7: 9, grades: [row(5, 40), row(4, 40), row(3, 40), row(2, 40), row(1, 40)], consequences: [top(1), top(2)] }).every((s) => !/harder|stricter|longer|more consequences/i.test(s.text) && !/\p{Extended_Pictographic}/u.test(s.text)));
}

// ── 9. The colors that mean something ───────────────────────────────────────────────────────
{
  const css = readFileSync(ROOT + "/app/globals.css", "utf8");
  for (const key of SIG.SIGNAL_KEYS) ok(`the stylesheet has the same ${key}`, css.includes(`--sig-${key}: ${SIG.SIGNAL[key]};`));
  eq("seven colors, each its own", [SIG.SIGNAL_KEYS.length, new Set(Object.values(SIG.SIGNAL)).size], [7, 7]);
  eq("a slip wears its level's color: yellow, orange, red; made right, green", [S.SLIP_COLOR[1], S.SLIP_COLOR[2], S.SLIP_COLOR[3], S.SLIP_RIGHT_COLOR].map((c) => /--sig-(\w+)/.exec(c)[1]), ["yellow", "orange", "red", "green"]);
  eq("the color a slip shows right now", [S.slipColor({ level: 3 }), S.slipColor({ level: 3, fixed_at: "2026-12-15T10:00:00Z" }), S.slipColor({})].map((c) => /--sig-(\w+)/.exec(c)[1]), ["red", "green", "yellow"]);
  eq("the plan's lines know which level they are about", ["A small slip: make it right.", "A broken rule costs 5 stars.", "A serious slip brings a calm-down break.", "Never more than 15 stars in a day."].map(D.planLineLevel), [1, 2, 3, null]);
  ok("every line the plan says about a level is found", D.planLines(D.presetPlan("firm", 5), { age: 9, hasThings: true, checkAt: 1140 }, "kid").filter((l) => D.planLineLevel(l)).length === 3);
}

// ── 10. A kid's school color chart ──────────────────────────────────────────────────────────
{
  const none = K.readChart(null);
  eq("no chart: off, all seven colors by their usual names, no stars", [none.on, none.board, none.colors.map((c) => c.key).join(" "), none.colors.every((c) => c.stars === 0), none.colors[3].name], [false, true, "pink purple blue green yellow orange red", true, "Ready to learn"]);
  const mine = K.readChart({ colorChart: { on: true, board: false, colors: [{ key: "red", name: "  Parent call  " }, { key: "green", name: "", stars: 2 }, { key: "blue", name: "Super", stars: 99 }, { key: "green", name: "twice" }, { key: "teal", name: "not a color" }, { key: "yellow", stars: -4 }] } });
  eq("a family's chart: its own colors, best first, named their way, junk held", mine, { on: true, colors: [{ key: "blue", name: "Super", stars: 10 }, { key: "green", name: "Ready to learn", stars: 2 }, { key: "yellow", name: "Think about it", stars: 0 }, { key: "red", name: "Parent call", stars: 0 }], board: false });
  eq("what's stored reads back the same", K.readChart({ colorChart: K.chartJson(mine) }), mine);
  eq("a family keeps charts once one kid's is switched on", [K.familyUsesColors([{ settings: {} }, { settings: { colorChart: { on: true } } }]), K.familyUsesColors([{ settings: { colorChart: { on: false } } }, { settings: null }]), K.familyUsesColors(undefined)], [true, false, false]);
  eq("…then every kid has one by default, until it's switched off for them", [K.readChart({}, true).on, K.readChart({ colorChart: { on: false } }, true).on, K.readChart({ colorChart: { on: true } }, false).on, K.readChart({}, false).on, K.readChart({}, true).board], [true, false, true, false, true]);
  eq("a color gives at home, never takes", [K.colorStars(mine, "green"), K.colorStars(mine, "red"), K.colorStars(mine, "pink"), K.colorStars(mine, null), mine.colors.every((c) => c.stars >= 0)], [2, 0, 0, 0, true]);
  eq("what the school calls it", [K.colorName(mine, "blue"), K.colorName(mine, "pink"), K.colorName(mine, null), K.colorLabel("yellow"), K.colorHex("green"), K.colorHex("teal")], ["Super", "Pink", null, "Yellow", SIG.SIGNAL.green, null]);
  // Tuesday 2026-12-15.
  const rows = [{ child_id: "a", day: "2026-12-14", color: "green" }, { child_id: "a", day: "2026-12-15", color: "yellow" }, { child_id: "a", day: "2026-12-11", color: "blue" }, { child_id: "b", day: "2026-12-15", color: "red" }, { child_id: "a", day: "2026-12-16", color: "teal" }];
  const week = K.chartWeek(rows, "a", "2026-12-15");
  eq("the school week: Monday to Friday, today ringed, the rest still to come", week.map((d) => [d.letter, d.key.slice(8), d.color, d.today, d.ahead]), [["M", "14", "green", false, false], ["T", "15", "yellow", true, false], ["W", "16", null, false, true], ["T", "17", null, false, true], ["F", "18", null, false, true]]);
  eq("at the weekend it's the week that just ended", [K.chartWeek(rows, "a", "2026-12-19").map((d) => d.key.slice(8)).join(" "), K.chartWeek(rows, "a", "2026-12-20").map((d) => d.key.slice(8)).join(" "), K.chartWeek(rows, "a", "2026-12-21").map((d) => d.key.slice(8)).join(" ")], ["14 15 16 17 18", "14 15 16 17 18", "21 22 23 24 25"]);
  eq("a week that crosses a month", K.chartWeek([], "a", "2027-01-01").map((d) => d.key), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  eq("two weeks for the phone, oldest first", K.chartWeeks(rows, "a", "2026-12-15", 2).map((w) => w.map((d) => d.color ?? "-").join(" ")), ["- - - - blue", "green yellow - - -"]);
  eq("last week has no today and nothing still to come", K.chartWeeks(rows, "a", "2026-12-15", 2)[0].some((d) => d.today || d.ahead), false);
  eq("today's color", [K.colorToday(rows, "a", "2026-12-15"), K.colorToday(rows, "a", "2026-12-17"), K.colorToday(rows, "b", "2026-12-15"), K.colorToday(rows, "a", "2026-12-16")], ["yellow", null, "red", null]);
  eq("the week in words", [K.weekWords(week, K.readChart(null)), K.weekWords(K.chartWeek([], "a", "2026-12-15"), none)], ["This week: Monday green, today yellow. Today: Think about it", "No colors yet this week"]);
  ok("the usual names fit a phone, and none is an emoji", K.CHART_PALETTE.every((p) => p.name.length <= 24 && p.label.length <= 8 && !/\p{Extended_Pictographic}/u.test(p.name + p.label)));
}

console.log(fails ? `\n${fails} failed, ${passes} passed` : `All good: ${passes} checks on the day's score, what a slip sets off, and the school color chart.`);
process.exit(fails ? 1 : 0);
