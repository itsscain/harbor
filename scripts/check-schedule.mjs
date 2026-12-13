#!/usr/bin/env node
// Checks the edges of "when does a routine happen" (lib/kiosk/schedule.ts, dayOff.ts, calendar.ts):
//   node scripts/check-schedule.mjs
// 1. A grounded kid's earlier bedtime: only the routine that IS bedtime moves, and only while grounded.
// 2. Days off (no school, a break, one kid home): school-day routines rest, weekend ones run,
//    everything else keeps its own days.
// 3. A grounding with an end time (lib/kiosk/grounding.ts): in force until that minute, how it's
//    said to a kid ("until 6:00 PM", "2 hours 10 minutes to go"), and the ring that drains.

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const S = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/schedule.ts").href);
const D = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/dayOff.ts").href);
const C = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/calendar.ts").href);
const T = await jiti.import(pathToFileURL(ROOT + "/lib/tz.ts").href);
const G = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/grounding.ts").href);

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

// ── 1. A grounded kid's earlier bedtime ───────────────────────────────────────
const KID = "kid-1";
const routine = (id, start, end, extra = {}) => ({ id, child_id: KID, name: id, type: "schedule", active: true, sort_order: 0, start_time: start, end_time: end, days_of_week: null, ...extra });
const ctx = (settings, grounded = true, more = {}) => ({ schedule_templates: [], routine_child_overrides: [], children: [{ id: KID, settings }], grounded: grounded ? [KID] : [], ...more });
const win = (r, c) => {
  const w = S.effectiveSchedule(r, KID, c);
  return [w.start_time, w.end_time, w.earlier];
};
const usual = { bedtime: "20:00", groundedBedtime: "19:00" };

eq("grounded: bedtime opens (and ends) an hour sooner", win(routine("Bedtime", "19:00", "20:30"), ctx(usual)), ["18:00", "19:30", 60]);
eq("not grounded: bedtime is where it always is", win(routine("Bedtime", "19:00", "20:30"), ctx(usual, false)), ["19:00", "20:30", 0]);
eq("the late night after church doesn't move (it starts after their bedtime)", win(routine("Wednesday bedtime", "20:15", "21:30"), ctx(usual)), ["20:15", "21:30", 0]);
eq("the morning doesn't move", win(routine("School morning", "06:30", "08:00"), ctx(usual)), ["06:30", "08:00", 0]);
eq("after school doesn't move", win(routine("After school", "14:15", "17:30"), ctx(usual)), ["14:15", "17:30", 0]);
eq("a routine that ends a little before lights-out is still bedtime", win(routine("Bedtime", "19:00", "19:45"), ctx(usual)), ["18:00", "18:45", 60]);
eq("a bedtime that starts right at their bedtime moves too", win(routine("Bedtime", "20:00", "20:45"), ctx(usual)), ["19:00", "19:45", 60]);
eq("an early-evening routine that ends half an hour before bedtime doesn't move", win(routine("Club night", "16:45", "19:30"), ctx(usual)), ["16:45", "19:30", 0]);
eq("dinner that ends right at bedtime doesn't move", win(routine("Dinner", "19:00", "20:00"), ctx(usual)), ["19:00", "20:00", 0]);
eq("a wind-down that ends right at bedtime does", win(routine("Wind-down", "19:15", "20:00"), ctx(usual)), ["18:15", "19:00", 60]);
{
  // A little one whose "bedtime" is when the routine starts (6:30), grounded bedtime 6:00.
  const little = ctx({ bedtime: "18:30", groundedBedtime: "18:00" });
  eq("bedtime that starts at their bedtime: half an hour sooner", win(routine("Bedtime", "18:30", "20:00"), little), ["18:00", "19:30", 30]);
  eq("…and the club night before it stays put", win(routine("Club night", "16:45", "18:00"), little), ["16:45", "18:00", 0]);
  eq("…and the late bedtime after a night out stays put", win(routine("Wednesday bedtime", "20:15", "21:30"), little), ["20:15", "21:30", 0]);
}
eq("no grounded bedtime set: nothing moves", win(routine("Bedtime", "19:00", "20:30"), ctx({ bedtime: "20:00" })), ["19:00", "20:30", 0]);
eq("a grounded bedtime that isn't earlier is ignored", win(routine("Bedtime", "19:00", "20:30"), ctx({ bedtime: "20:00", groundedBedtime: "20:30" })), ["19:00", "20:30", 0]);
eq("no usual bedtime: nothing to measure from", win(routine("Bedtime", "19:00", "20:30"), ctx({ groundedBedtime: "19:00" })), ["19:00", "20:30", 0]);
eq("a routine with no time has nothing to move", win(routine("Bedtime", null, null), ctx(usual)), [null, null, 0]);
{
  // The wall works out who's grounded from the groundings it holds.
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const g = { id: "g", child_id: KID, started_on: key, ends_on: null, status: "active", pause_fun: true, pause_rewards: true, pause_screen_time: true, reason: null, note: null, privileges_lost: null };
  const wall = { schedule_templates: [], routine_child_overrides: [], children: [{ id: KID, settings: usual }], groundings: [g] };
  eq("on the wall (from its groundings)", win(routine("Bedtime", "19:00", "20:30"), wall), ["18:00", "19:30", 60]);
  eq("ended grounding: back to normal", win(routine("Bedtime", "19:00", "20:30"), { ...wall, groundings: [{ ...g, status: "ended" }] }), ["19:00", "20:30", 0]);
  eq("a server's own list wins over stale groundings", win(routine("Bedtime", "19:00", "20:30"), { ...wall, grounded: [] }), ["19:00", "20:30", 0]);
}
{
  // On top of a per-child time change (a shared routine this kid does 15 minutes later).
  const c = ctx(usual, true, { routine_child_overrides: [{ id: "o", routine_id: "Bedtime", child_id: KID, enabled: true, time_offset_min: 15 }] });
  eq("with their own 15-minute offset", win(routine("Bedtime", "19:00", "20:30"), c), ["18:15", "19:45", 60]);
}

// ── 2. Days off ───────────────────────────────────────────────────────────────
const MF = [1, 2, 3, 4, 5];
eq("school days (Mon–Fri) rest on a day off", D.runsOnDayOff(MF, 2), false);
eq("Mon–Thu counts as school days too", D.runsOnDayOff([1, 2, 3, 4], 2), false);
eq("a weekend routine runs on a day off", D.runsOnDayOff([0, 6], 2), true);
eq("an every-day routine runs", [D.runsOnDayOff(null, 2), D.runsOnDayOff([], 2)], [true, true]);
eq("Wednesday night still happens on a Wednesday off", [D.runsOnDayOff([3], 3), D.runsOnDayOff([3], 2)], [true, false]);
eq('"not Wednesdays" keeps its own days', [D.runsOnDayOff([0, 1, 2, 4, 5, 6], 3), D.runsOnDayOff([0, 1, 2, 4, 5, 6], 2)], [false, true]);
eq("Tuesday & Thursday practice keeps its days", [D.runsOnDayOff([2, 4], 2), D.runsOnDayOff([2, 4], 3)], [true, false]);

const TZ = "America/New_York";
const tue = new Date(T.wallTimeToUtcMs("2026-12-22T12:00", TZ)); // a Tuesday
const sat = new Date(T.wallTimeToUtcMs("2026-12-26T12:00", TZ));
const brk = [{ from: "2026-12-21", to: "2027-01-01", label: "Christmas break" }];
eq("an ordinary Tuesday: school morning runs", C.runsToday(MF, TZ, tue), true);
eq("a Tuesday in the break: school morning rests", C.runsToday(MF, TZ, tue, { list: brk, childId: "a" }), false);
eq("…and the weekend morning runs instead", C.runsToday([0, 6], TZ, tue, { list: brk, childId: "a" }), true);
eq("a Saturday in the break is just a Saturday", [C.runsToday(MF, TZ, sat, { list: brk }), C.runsToday([0, 6], TZ, sat, { list: brk })], [false, true]);
eq("the day after the break: back to school", C.runsToday(MF, TZ, new Date(T.wallTimeToUtcMs("2027-01-04T12:00", TZ)), { list: brk, childId: "a" }), true);
{
  const sick = [{ from: "2026-12-22", to: "2026-12-22", who: ["a"] }];
  eq("one kid home sick: their school morning rests", C.runsToday(MF, TZ, tue, { list: sick, childId: "a" }), false);
  eq("…their sister still has school", C.runsToday(MF, TZ, tue, { list: sick, childId: "b" }), true);
  eq("a sick day isn't a day off for the family", [!!D.dayOffOn(sick, "2026-12-22"), !!D.dayOffOn(sick, "2026-12-22", "a")], [false, true]);
}
eq(
  "taking today back out of a break keeps the rest of it",
  D.withoutDay(brk, "2026-12-24", "2026-12-25", "2026-12-23"),
  [{ from: "2026-12-21", to: "2026-12-23", label: "Christmas break" }, { from: "2026-12-25", to: "2027-01-01", label: "Christmas break" }],
);
eq("…and a one-day day off just goes", D.withoutDay([{ from: "2026-12-24", to: "2026-12-24" }], "2026-12-24", "2026-12-25", "2026-12-23"), []);
eq("what's over is forgotten, soonest first", D.tidyDaysOff([{ from: "2027-02-15", to: "2027-02-15" }, { from: "2026-11-26", to: "2026-11-27" }, ...brk], "2026-12-11").map((d) => d.from), ["2026-12-21", "2027-02-15"]);
eq("bad entries are dropped on read", D.daysOffFrom({ days_off: [{ from: "2026-12-21", to: "2026-12-20" }, { from: "x" }, null, { from: "2026-12-21", to: "2026-12-21", who: ["a", 3] }] }), [{ from: "2026-12-21", to: "2026-12-21", label: null, who: ["a"] }]);
eq("how a stretch reads", [D.dayOffSpan(brk[0], "2026-12-11"), D.dayOffSpan({ from: "2026-12-11", to: "2026-12-11" }, "2026-12-11"), D.dayOffSpan({ from: "2026-12-14", to: "2026-12-14" }, "2026-12-11")], ["Dec 21 – Jan 1", "Today", "Mon, Dec 14"]);

// ── 3. A grounding that ends at a set time ────────────────────────────────────
{
  const TZ = "America/New_York";
  const at = (day, hhmm) => T.wallTimeToUtcMs(`${day}T${hhmm}`, TZ);
  const now = at("2026-12-11", "15:50"); // a Friday afternoon
  const g = (over = {}) => ({ id: "g1", child_id: "kid-1", reason: null, note: null, started_on: "2026-12-11", ends_on: null, pause_rewards: true, pause_screen_time: true, pause_fun: true, privileges_lost: null, status: "active", ...over });
  const iso = (ms) => new Date(ms).toISOString();
  const six = at("2026-12-11", "18:00");

  const open = G.activeGroundingFor([g()], "kid-1", now);
  eq("the switch alone: grounded, no end", [open.openEnded, open.endsAt], [true, null]);
  const timed = G.activeGroundingFor([g({ ends_at: iso(six) })], "kid-1", now);
  eq("with a time: grounded, not open-ended, ends then", [timed.openEnded, timed.endsAt === six, timed.lastDay], [false, true, true]);
  eq("one minute before it ends: still grounded", !!G.activeGroundingFor([g({ ends_at: iso(six) })], "kid-1", six - 60_000), true);
  eq("the minute it ends: not grounded, whatever the row says", G.activeGroundingFor([g({ ends_at: iso(six) })], "kid-1", six), null);
  eq("…and so their fun steps are back", G.funPausedFor([g({ ends_at: iso(now - 1000) })], "kid-1"), false);
  eq("a row a grown-up ended is over at once", G.activeGroundingFor([g({ ends_at: iso(six), status: "ended" })], "kid-1", now), null);
  eq("someone else's grounding isn't theirs", G.activeGroundingFor([g({ ends_at: iso(six) })], "kid-2", now), null);

  eq("the phone reads the same rule", [G.groundingInForce({ status: "active", ends_at: iso(six) }, now, "2026-12-11"), G.groundingInForce({ status: "active", ends_at: iso(six) }, six + 1, "2026-12-11"), G.groundingInForce({ status: "active", ends_on: null }, now, "2026-12-11"), G.groundingInForce({ status: "active", ends_on: "2026-12-10" }, now, "2026-12-11"), G.groundingInForce({ status: "active", ends_on: "2026-12-11" }, now, "2026-12-11"), G.groundingInForce({ status: "ended", ends_on: null }, now, "2026-12-11")], [true, false, true, false, true, false]);

  eq("until: later today", G.untilWords(six, now, TZ), "6:00 PM");
  eq("until: tomorrow", G.untilWords(at("2026-12-12", "08:00"), now, TZ), "tomorrow at 8:00 AM");
  eq("until: this week", G.untilWords(at("2026-12-14", "08:00"), now, TZ), "Monday at 8:00 AM");
  eq("until: further off", G.untilWords(at("2026-12-20", "19:30"), now, TZ), "Dec 20 at 7:30 PM");

  eq("how long: minutes", [G.leftWords(now + 20 * 60_000, now), G.leftWords(now + 60_000, now), G.leftWords(now + 20_000, now)], ["20 minutes", "1 minute", "1 minute"]);
  eq("how long: hours and minutes", [G.leftWords(six, now), G.leftWords(now + 3 * 3_600_000, now), G.leftWords(now + 61 * 60_000, now)], ["2 hours 10 minutes", "3 hours", "1 hour 1 minute"]);
  eq("how long: a day or two keeps its hours", [G.leftWords(now + 27 * 3_600_000, now), G.leftWords(now + 48 * 3_600_000, now)], ["1 day 3 hours", "2 days"]);
  eq("how long: longer is whole days", [G.leftWords(now + (4 * 24 + 5) * 3_600_000, now), G.leftWords(now + (4 * 24 + 14) * 3_600_000, now)], ["4 days", "5 days"]);
  eq("never seconds", /second/.test(G.leftWords(now + 5000, now)), false);

  const began = now - 3_600_000; // an hour ago
  const ring = (t) => Math.round(G.groundingLeftShare(G.activeGroundingFor([g({ ends_at: iso(began + 4 * 3_600_000), created_at: iso(began) })], "kid-1", t), t) * 100);
  eq("the ring: full when it starts, a quarter gone after an hour of four, nearly empty at the end", [ring(began), ring(now), ring(began + 4 * 3_600_000 - 60_000)], [100, 75, 0]);
  eq("no ring without an end time", G.groundingLeftShare(open, now), null);

  // Stars for time off (0098): what the wall offers. (The server decides the trade itself.)
  {
    const set = { on: true, stars: 50, kind: "minutes", amount: 60 };
    // Grounded an hour ago until four hours from then: 3 hours to go, 4 hours in all.
    const four = (over = {}) => G.activeGroundingFor([g({ created_at: iso(began), ends_at: iso(began + 4 * 3_600_000), ...over })], "kid-1", now);
    eq("the family's setting, made safe", [G.readTimeOff(null), G.readTimeOff({ groundedTimeOff: { on: true, stars: "20", kind: "percent", amount: 25 } }), G.readTimeOff({ groundedTimeOff: { on: "yes", stars: -4, amount: 99999 } })], [{ on: false, stars: 50, kind: "minutes", amount: 60 }, { on: true, stars: 20, kind: "percent", amount: 25 }, { on: false, stars: 1, kind: "minutes", amount: 1440 }]);
    eq("switched off: nothing is offered", G.timeOffOffer({ ...set, on: false }, four(), 500, now), null);
    eq("no end time: nothing to take time off", G.timeOffOffer(set, open, 500, now), null);
    eq("enough stars: an hour off, ready", G.timeOffOffer(set, four(), 60, now), { minutes: 60, stars: 50, need: 0, state: "ready" });
    eq("not enough yet: how many more", G.timeOffOffer(set, four(), 38, now), { minutes: 60, stars: 50, need: 12, state: "stars" });
    eq("half the grounding is the most that can be earned back", [G.timeOffOffer(set, four({ ends_at: iso(began + 3 * 3_600_000), earned_back_min: 60 }), 500, now).state, G.timeOffOffer(set, four({ ends_at: iso(began + 2 * 3_600_000), earned_back_min: 120 }), 500, now).state], ["ready", "cap"]);
    eq("a short grounding just begun: an hour would be more than half of it", G.timeOffOffer(set, G.activeGroundingFor([g({ created_at: iso(now), ends_at: iso(now + 90 * 60_000) })], "kid-1", now), 500, now).state, "cap");
    eq("…and in its last half hour there is nothing to buy: an hour is more than what's left", G.timeOffOffer(set, G.activeGroundingFor([g({ created_at: iso(began), ends_at: iso(began + 90 * 60_000) })], "kid-1", now), 500, now).state, "soon");
    eq("a quarter of what's left, to the next five minutes", G.timeOffOffer({ ...set, kind: "percent", amount: 25 }, four(), 500, now).minutes, 45);
    // A trade is always the whole thing the family priced, never the last minutes for the full price.
    const last = (min, over = {}) => G.activeGroundingFor([g({ created_at: iso(now - 5 * 3_600_000), ends_at: iso(now + min * 60_000), ...over })], "kid-1", now);
    eq("less than a whole trade left: nothing to buy, however many stars", [G.timeOffOffer({ ...set, amount: 30 }, last(12), 500, now).state, G.timeOffOffer(set, last(6), 500, now).state, G.timeOffOffer(set, last(59), 500, now).state], ["soon", "soon", "soon"]);
    eq("exactly one trade left: it can be taken", G.timeOffOffer(set, last(60), 500, now), { minutes: 60, stars: 50, need: 0, state: "ready" });
    eq("almost there comes before 'not enough stars'", G.timeOffOffer(set, last(20), 0, now).state, "soon");
    eq("a share of what's left: 15 minutes is the smallest trade", [G.timeOffOffer({ ...set, kind: "percent", amount: 25 }, last(40), 500, now).state, G.timeOffOffer({ ...set, kind: "percent", amount: 25 }, last(60), 500, now), G.timeOffOffer({ ...set, kind: "percent", amount: 50 }, last(20), 500, now).state], ["soon", { minutes: 15, stars: 50, need: 0, state: "ready" }, "soon"]);
    eq("a length of time in words", [G.spanWords(30), G.spanWords(60), G.spanWords(90), G.spanWords(120), G.spanWords(45)], ["30 minutes", "1 hour", "1 hour 30 minutes", "2 hours", "45 minutes"]);
    const pct = (r) => [Math.round(r.now * 100), Math.round(r.end * 100), r.earnedMin, r.totalMin];
    eq("the way back: a quarter of the way, the finish at the far end", pct(G.groundingRoute(four(), now)), [25, 100, 0, 240]);
    eq("…and after an hour is earned back the finish is three quarters along", pct(G.groundingRoute(four({ ends_at: iso(began + 3 * 3_600_000), earned_back_min: 60 }), now)), [25, 75, 60, 240]);
    eq("no path without an end time", G.groundingRoute(open, now), null);
    // Something to count along the way: a mark per hour to go, or per day to go.
    const marks = (a) => { const m = G.routeMarks(G.groundingRoute(a, now)); return m ? [m.unit, m.at.length] : null; };
    eq("three hours to go: a mark for each of the two hours in between", marks(four()), ["hour", 2]);
    eq("five days to go: a mark for each day", marks(G.activeGroundingFor([g({ created_at: iso(now - 19 * 3_600_000), ends_at: iso(now + 5 * 86_400_000 + 6 * 60_000) })], "kid-1", now)), ["day", 5]);
    eq("eighteen hours, the last hour, or a month: no marks", [marks(last(18 * 60)), marks(last(50)), marks(last(30 * 24 * 60))], [null, null, null]);
    eq("the marks sit between now and the end", (() => { const r = G.groundingRoute(four(), now); return G.routeMarks(r).at.every((t) => t > r.now && t < r.end); })(), true);
  }

  eq("just over: said for two minutes, then not", [G.groundingJustOver([g({ ends_at: iso(six) })], "kid-1", six + 30_000) === six, G.groundingJustOver([g({ ends_at: iso(six) })], "kid-1", six + 121_000), G.groundingJustOver([g({ ends_at: iso(six) })], "kid-1", six - 1), G.groundingJustOver([g()], "kid-1", now)], [true, null, null, null]);
}

console.log(fails ? `\n${fails} failed, ${passes} passed.` : `\nAll good — ${passes} checks passed.`);
process.exit(fails ? 1 : 0);
