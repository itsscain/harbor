#!/usr/bin/env node
// Checks the rules for slips and the bin (lib/slips.ts): what a good day is, what is still to
// make right, when a good day pays off, when a thing comes back, and what the phone suggests.
//   node scripts/check-slips.mjs

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const S = await jiti.import(pathToFileURL(ROOT + "/lib/slips.ts").href);
const C = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/coach.ts").href);
const A = await jiti.import(pathToFileURL(ROOT + "/components/kiosk/learn/art/index.ts").href);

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
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// Tuesday 2026-12-15, 4:00 PM in New York (EST = UTC-5).
const NOW = Date.parse("2026-12-15T21:00:00Z");
const TODAY = "2026-12-15";
const at = (dayOffset, hhmm) => new Date(Date.parse(`${S.addDays(TODAY, dayOffset)}T${hhmm}:00-05:00`)).toISOString();
let n = 0;
const slip = (child, dayOffset, hhmm, o = {}) => ({ id: `s${++n}`, child_id: child, label: o.label ?? "Plate left out", emoji: "🍽️", fix: "fix" in o ? o.fix : "Take it to the sink.", happened_at: at(dayOffset, hhmm), fixed_at: o.fixed ?? null, deleted_at: o.deleted ?? null, rule_id: o.rule ?? null });

// ── 1. Days ─────────────────────────────────────────────────────────────────────────────────
eq("a day on", S.addDays("2026-12-31", 1), "2027-01-01");
eq("a day back over a month", S.addDays("2026-03-01", -1), "2026-02-28");
eq("the day the clocks change is still one day", S.addDays("2026-03-08", 1), "2026-03-09");
{
  // 11:30 PM in New York is already tomorrow in UTC: it's still today's slip.
  const late = slip("a", 0, "23:30");
  eq("a late-evening slip belongs to the family's day", S.slipDay(late, TZ), TODAY);
  const early = slip("a", 0, "00:20");
  eq("just after midnight is the new day", S.slipDay(early, TZ), TODAY);
}

// ── 2. A good day ───────────────────────────────────────────────────────────────────────────
eq("none is clear", S.dayState(0, 3), "clear");
eq("under the goal is good", S.dayState(2, 3), "good");
eq("on the goal is good", S.dayState(3, 3), "good");
eq("past the goal is over", S.dayState(4, 3), "over");
eq("a goal of none: one is over", S.dayState(1, 0), "over");
{
  const list = [slip("a", 0, "08:00"), slip("a", 0, "12:00", { fixed: at(0, "12:10") }), slip("a", 0, "15:00", { fix: null }), slip("b", 0, "09:00"), slip("a", -1, "09:00"), slip("a", 0, "10:00", { deleted: at(0, "10:05") })];
  const t = S.tallyDay(list, "a", TODAY, TZ, 3);
  eq("today counts this kid's, not a sibling's or a removed one", t.count, 3);
  eq("made right", t.fixed, 1);
  eq("still to make right (the one with nothing to fix isn't)", t.open, 1);
  eq("on the line", [t.state, t.spare], ["good", 0]);
  eq("a made-right slip still counts for the day", S.tallyDay([slip("a", 0, "12:00", { fixed: at(0, "12:01") })], "a", TODAY, TZ, 0).state, "over");
  ok("a good day", S.isGoodDay(t));
  ok("a day with none is a good day", S.isGoodDay(S.tallyDay([], "a", TODAY, TZ, 3)));
}

// ── 3. Still to make right, and the three-day lapse ─────────────────────────────────────────
{
  const list = [slip("a", 0, "15:00"), slip("a", -1, "09:00"), slip("a", -2, "17:00"), slip("a", -4, "09:00"), slip("a", 0, "14:00", { fix: null }), slip("a", 0, "13:00", { fixed: at(0, "13:05") })];
  const open = S.openSlips(list, "a", NOW);
  eq("three are still open", open.length, 3);
  ok("oldest first", open[0].happened_at < open[1].happened_at && open[1].happened_at < open[2].happened_at);
  eq("one from four days ago has lapsed", open.some((s) => s.happened_at === at(-4, "09:00")), false);
  eq("just inside three days", S.openSlips([slip("a", -3, "16:30")], "a", NOW).length, 1);
  eq("just outside", S.openSlips([slip("a", -3, "15:30")], "a", NOW).length, 0);
}

// ── 4. Settings ─────────────────────────────────────────────────────────────────────────────
eq("defaults", S.readSlipSettings(null), { goal: 3, stars: 2, things: [], focus: [] });
eq("a goal of none is kept", S.readSlipSettings({ slipGoal: 0 }).goal, 0);
eq("a wild goal is held", S.readSlipSettings({ slipGoal: 99 }).goal, S.SLIP_GOAL_MOST);
eq("stars off", S.readSlipSettings({ slipStars: 0 }).stars, 0);
eq("junk is the default", S.readSlipSettings({ slipGoal: "lots", slipStars: "x" }), { goal: 3, stars: 2, things: [], focus: [] });
{
  const t = S.readSlipSettings({ things: [{ id: "1", name: " Tablet ", pic: "📱" }, { id: "2", name: "tablet" }, { id: "1", name: "Bike" }, { name: "No id" }, { id: "3", name: "" }, { id: "4", name: "Bike", pic: "" }] }).things;
  eq("things are cleaned (no doubles, no blanks)", t, [{ id: "1", name: "Tablet", pic: "📱" }, { id: "4", name: "Bike", pic: null }]);
  eq("no more than twelve things", S.readSlipSettings({ things: Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, name: `Thing ${i}` })) }).things.length, S.THINGS_MOST);
  eq("working on: four at most, no doubles", S.readSlipSettings({ slipFocus: ["a", "b", "a", "c", "d", "e", 5] }).focus, ["a", "b", "c", "d"]);
}
eq("off the shared board unless switched on", [S.slipsOnBoard(null), S.slipsOnBoard({}), S.slipsOnBoard({ slipsOnBoard: "yes" }), S.slipsOnBoard({ slipsOnBoard: true })], [false, false, false, true]);
eq("old enough", [S.slipsAllowed(null, NOW), S.slipsAllowed("2022-12-15", NOW), S.slipsAllowed("2022-12-16", NOW), S.slipsAllowed("2016-05-01", NOW), S.slipsAllowed("not a date", NOW)], [true, true, false, true, true]);

// ── 5. The good day's stars: the same evening ───────────────────────────────────────────────
eq("7 PM without a bedtime", S.goodDayMinute({}), 19 * 60);
eq("half an hour before bed", S.goodDayMinute({ bedtime: "20:00" }), 19 * 60 + 30);
eq("never before 5 PM", S.goodDayMinute({ bedtime: "16:30" }), 17 * 60);
eq("never after 9 PM", S.goodDayMinute({ bedtime: "23:00" }), 21 * 60);
{
  const good = S.tallyDay([slip("a", 0, "08:00")], "a", TODAY, TZ, 3);
  const none = S.tallyDay([], "a", TODAY, TZ, 3);
  const over = S.tallyDay([1, 2, 3, 4].map(() => slip("a", 0, "08:00")), "a", TODAY, TZ, 3);
  eq("not before its time", S.goodDayOf(good, {}, 18 * 60 + 59, true).landed, false);
  eq("at its time", S.goodDayOf(good, {}, 19 * 60, true), { good: true, landed: true, stars: 2, at: 1140 });
  eq("one more for a day with none", S.goodDayOf(none, {}, 20 * 60, true).stars, 3);
  eq("past the goal: nothing, and nothing taken", S.goodDayOf(over, {}, 20 * 60, true), { good: false, landed: false, stars: 0, at: 1140 });
  eq("stars switched off: the day is still good", S.goodDayOf(none, { slipStars: 0 }, 20 * 60, true), { good: true, landed: true, stars: 0, at: 1140 });
  eq("a family that isn't using slips gets none", S.goodDayOf(none, {}, 20 * 60, false).landed, false);
  eq("in use: a slip in the last two weeks, anyone's", [S.slipsInUse([slip("b", -13, "09:00")], NOW), S.slipsInUse([slip("b", -15, "09:00")], NOW), S.slipsInUse([], NOW), S.slipsInUse([slip("b", -1, "09:00", { deleted: at(0, "01:00") })], NOW)], [true, false, false, false]);
}

// ── 6. The bin: always a clock ──────────────────────────────────────────────────────────────
{
  const bin = (o = {}) => ({ id: "b1", child_id: "a", name: "Tablet", emoji: "📱", reason: null, started_at: at(0, "15:00"), ends_at: at(0, "19:00"), early_on_fix: false, returned_at: null, deleted_at: null, ...o });
  const ctx = (slips, now = NOW) => ({ slips, now });
  eq("in the bin until its time", S.binStatus(bin(), ctx([])).held, true);
  eq("back the minute its time comes", S.binStatus(bin(), ctx([], Date.parse(at(0, "19:00")))).held, false);
  eq("a grown-up gave it back", S.binStatus(bin({ returned_at: at(0, "15:30") }), ctx([])).held, false);
  // Sooner when it's all made right.
  const open = slip("a", 0, "14:00");
  const fixedBefore = slip("a", 0, "13:00", { fixed: at(0, "13:30") });
  const fixedAfter = slip("a", 0, "14:30", { fixed: at(0, "15:20") });
  eq("sooner: something still to make right", [S.binStatus(bin({ early_on_fix: true }), ctx([open, fixedAfter])).held, S.binStatus(bin({ early_on_fix: true }), ctx([open, fixedAfter])).left], [true, 1]);
  eq("sooner: all made right since it went in", S.binStatus(bin({ early_on_fix: true }), ctx([fixedAfter])).held, false);
  eq("sooner needs a fix made AFTER it went in", S.binStatus(bin({ early_on_fix: true }), ctx([fixedBefore])).held, true);
  eq("sooner with nothing to fix at all: it waits for its time", S.binStatus(bin({ early_on_fix: true }), ctx([])).held, true);
  eq("not chosen: fixing doesn't bring it back", S.binStatus(bin(), ctx([fixedAfter])).held, true);
  eq("a sibling's fixes don't count", S.binStatus(bin({ early_on_fix: true }), ctx([{ ...fixedAfter, child_id: "b" }])).held, true);
  eq("what's in the bin", S.binOf([bin(), bin({ id: "b2", name: "Bike", returned_at: at(0, "15:10") }), bin({ id: "b3", child_id: "b" })], "a", ctx([])).map((s) => s.item.id), ["b1"]);
  eq("back lately: marked back", S.binBackLately([bin({ returned_at: at(0, "15:30") })], "a", ctx([])).length, 1);
  eq("back lately: its time came and the row hasn't caught up", S.binBackLately([bin()], "a", ctx([], Date.parse(at(0, "19:05")))).length, 1);
  eq("back long ago is no news", S.binBackLately([bin({ returned_at: at(-1, "01:00") })], "a", ctx([])).length, 0);
  eq("still in the bin is not back", S.binBackLately([bin()], "a", ctx([])).length, 0);
  eq("the ring: half way", S.binLeftShare(bin(), Date.parse(at(0, "17:00"))), 0.5);
  eq("the ring never goes past its ends", [S.binLeftShare(bin(), Date.parse(at(0, "12:00"))), S.binLeftShare(bin(), Date.parse(at(1, "12:00")))], [1, 0]);
  eq("the kid's words", S.binWords(S.binStatus(bin(), ctx([])), NOW, TZ), { back: "Back at 7:00 PM", sooner: null });
  eq("the kid's words, tomorrow", S.binWords(S.binStatus(bin({ ends_at: at(1, "07:00") }), ctx([])), NOW, TZ).back, "Back tomorrow at 7:00 AM");
  eq("the kid's words, sooner", S.binWords(S.binStatus(bin({ early_on_fix: true }), ctx([open, open])), NOW, TZ).sooner, "Or sooner: 2 to make right");
  eq("the phone's words", S.binWordsShort(S.binStatus(bin({ early_on_fix: true }), ctx([open])), NOW, TZ), "back at 7:00 PM, or sooner once 1 slip is made right");
  eq("the phone offers tonight and tomorrow morning", S.binSuggest(NOW, TZ), { tonight: "2026-12-15T19:00", morning: "2026-12-16T07:00" });
  eq("late in the evening there's no tonight", S.binSuggest(Date.parse(at(0, "20:15")), TZ), { tonight: null, morning: "2026-12-16T07:00" });
  eq("early evening, tonight is later", S.binSuggest(Date.parse(at(0, "18:30")), TZ).tonight, "2026-12-15T20:30");
  ok("never longer than three days", S.BIN_LONGEST_MS <= 3 * DAY);
  ok("few things at once", S.BIN_MOST <= 3);
}

// ── 7. What the kid's screen needs ──────────────────────────────────────────────────────────
{
  const list = [slip("a", 0, "15:00"), slip("a", 0, "09:00", { fixed: at(0, "09:10") }), slip("a", -1, "18:00"), slip("b", 0, "12:00")];
  const k = S.kidSlips(list, [], "a", {}, NOW, TZ);
  eq("today", [k.today.count, k.today.fixed, k.today.open], [2, 1, 1]);
  eq("to make right: today's and yesterday's", k.open.length, 2);
  eq("the week is seven days, today last", [k.week.length, k.week[6].today, k.week[6].key, k.week[0].key], [7, true, TODAY, "2026-12-09"]);
  eq("weekday letters", k.week.map((d) => d.letter).join(""), "WTFSSMT");
  ok("something to show", k.any);
  eq("a sibling with none has nothing of their own to show", S.kidSlips(list, [], "c", {}, NOW, TZ).any, false);
  eq("…but their good day still pays off that evening", S.kidSlips(list, [], "c", {}, Date.parse(at(0, "19:30")), TZ).goodDay, { good: true, landed: true, stars: 3, at: 1140 });
  eq("today in words", S.todayWords(k.today, 3), { head: "2 slips today", sub: "1 more is still a good day." });
  eq("none today", S.todayWords(S.tallyDay([], "a", TODAY, TZ, 3), 3), { head: "No slips today", sub: "3 or fewer makes a good day." });
  eq("on the line", S.todayWords(S.tallyDay([1, 2, 3].map(() => slip("a", 0, "08:00")), "a", TODAY, TZ, 3), 3).sub, "Right on the good-day line.");
  eq("past it", S.todayWords(S.tallyDay([1, 2, 3, 4].map(() => slip("a", 0, "08:00")), "a", TODAY, TZ, 3), 3).sub, "Past the good-day line. Tomorrow starts fresh.");
  eq("when: today", S.slipWhen(slip("a", 0, "15:05"), NOW, TZ), "3:05 PM");
  eq("when: yesterday", S.slipWhen(slip("a", -1, "18:00"), NOW, TZ), "yesterday, 6:00 PM");
  eq("when: this week", S.slipWhen(slip("a", -3, "08:30"), NOW, TZ), "Saturday, 8:30 AM");
}

// ── 8. Two weeks of notes ───────────────────────────────────────────────────────────────────
{
  const list = [
    slip("a", 0, "07:30"), slip("a", 0, "15:10", { label: "Shoes left out" }),
    slip("a", -1, "18:20", { fixed: at(-1, "18:40") }), slip("a", -2, "07:40", { fixed: at(-2, "08:40") }), slip("a", -2, "19:00"), slip("a", -2, "19:30"), slip("a", -2, "20:00", { label: "Unkind words", fix: null }),
    slip("a", -8, "12:30", { fixed: at(-8, "12:35") }), slip("a", -9, "22:30", { label: "Shoes left out" }),
    slip("a", -20, "09:00"), slip("b", 0, "09:00"),
  ];
  const p = S.slipPatterns(list, "a", NOW, TZ, 3);
  eq("two weeks", [p.days.length, p.total, p.thisWeek, p.lastWeek], [14, 9, 7, 2]);
  eq("the most common first", p.top.map((t) => [t.label, t.count, t.week]), [["Plate left out", 6, 5], ["Shoes left out", 2, 1], ["Unkind words", 1, 1]]);
  eq("when it happens", p.parts.map((x) => x.count), [2, 2, 4, 1]);
  eq("made right, of those that could be", [p.fixed, p.fixable], [3, 8]);
  eq("the usual time to fix (the middle one)", p.usualFixMin, 20);
  eq("whole days counted from the first slip in view", [p.countedDays, p.goodDays], [9, 8]);
  eq("the ones that keep happening", S.repeatSlips(p).map((t) => t.label), ["Plate left out"]);
  const text = S.slipSummaryText("Milo", p, [], NOW, TZ);
  ok("the notes say what they are", /A family's own notes/.test(text) && /Not a measurement/.test(text));
  ok("the notes carry no emoji", !/\p{Extended_Pictographic}/u.test(text));
  ok("the notes read plainly", text.includes("Milo: slips, Dec 2 to Dec 15") && text.includes("9 slips in 14 days (7 in the last 7 days, 2 in the 7 before).") && text.includes("Most often: Plate left out (6), Shoes left out (2), Unkind words (1).") && text.includes("Made right: 3 of 8, usually within 20 minutes."));
  eq("nothing logged", S.slipSummaryText("Milo", S.slipPatterns([], "a", NOW, TZ, 3), [], NOW, TZ).split("\n")[1], "No slips logged.");
  eq("how long, said plainly", [S.spanShort(0.4), S.spanShort(20), S.spanShort(125), S.spanShort(3000)], ["under a minute", "20 minutes", "2 hours", "2 days"]);
}

// ── 9. A goal from the kid's own numbers ────────────────────────────────────────────────────
{
  const days = (counts) => {
    const list = [];
    counts.forEach((c, i) => {
      for (let k = 0; k < c; k++) list.push(slip("a", -(counts.length - i), "10:00"));
    });
    return S.slipPatterns(list, "a", NOW, TZ, 3);
  };
  eq("too few days to say", S.suggestGoal(days([5, 5, 5, 5]), 3), null);
  eq("missed most days: ease it to one met about three days in four", S.suggestGoal(days([5, 4, 5, 2, 5, 4, 5, 5]), 3), { goal: 5, met: 8, of: 8, why: "ease" });
  eq("met most days: nothing to say", S.suggestGoal(days([2, 3, 1, 3, 2, 4, 3, 0]), 3), null);
  eq("a week with room every day: it could come down", S.suggestGoal(days([1, 0, 1, 0, 1, 1, 0, 1]), 3), { goal: 1, met: 8, of: 8, why: "fit" });
  eq("never above the most", S.suggestGoal(days([8, 8, 8, 8, 8, 8]), 3)?.goal, S.SLIP_GOAL_MOST);
}

// ── 10. The words and pictures ──────────────────────────────────────────────────────────────
for (const s of S.SLIP_STARTERS) {
  ok(`"${s.title}" has a drawing`, A.hasPic(s.emoji));
  ok(`"${s.title}" is said in the recorded voice`, C.COACH_LINES.includes(s.title) && C.COACH_LINES.includes(s.fix));
  ok(`"${s.title}" says what makes it right, as something to do`, s.fix.length > 4 && s.fix.endsWith("."));
  ok(`"${s.title}" fits`, s.title.length <= 40 && s.fix.length <= 60);
}
ok("few starters: pick the ones that matter", S.SLIP_STARTERS.length <= 10);
for (const t of S.THING_STARTERS) ok(`"${t.name}" has a drawing`, A.hasPic(t.pic));
// Never a need: not food, sleep, school things, a comfort item or anything medical.
for (const t of S.THING_STARTERS) ok(`"${t.name}" is not something a kid needs`, !/food|snack|dinner|meal|bed|blanket|pillow|school|backpack|homework|book|medic|glasses|water|coat|shoes|lovey|stuff/i.test(t.name));
ok("the default fix is in the voice library", C.COACH_LINES.includes(S.SLIP_FIX_DEFAULT));
for (const l of C.SLIP_LINES) {
  ok(`"${l}" is in the voice library list`, C.COACH_LINES.includes(l));
  ok(`"${l}" never shames`, !/bad|naughty|shame|again\?|always|never|lazy|disappoint|trouble|punish|fault/i.test(l));
}
ok("a day's most is under ten", S.SLIP_DAY_MOST <= 8 && S.SLIP_HARD_DAY < S.SLIP_DAY_MOST);
ok("a slip nobody fixed lapses in days, not weeks", S.SLIP_OPEN_DAYS <= 3);

console.log(fails ? `\n${fails} failed, ${passes} passed` : `All good: ${passes} checks on slips and the bin.`);
process.exit(fails ? 1 : 0);
