#!/usr/bin/env node
// Checks the edges of "when does a routine happen" (lib/kiosk/schedule.ts, dayOff.ts, calendar.ts):
//   node scripts/check-schedule.mjs
// 1. A grounded kid's earlier bedtime: only the routine that IS bedtime moves, and only while grounded.
// 2. Days off (no school, a break, one kid home): school-day routines rest, weekend ones run,
//    everything else keeps its own days.

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const S = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/schedule.ts").href);
const D = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/dayOff.ts").href);
const C = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/calendar.ts").href);
const T = await jiti.import(pathToFileURL(ROOT + "/lib/tz.ts").href);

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

console.log(fails ? `\n${fails} failed, ${passes} passed.` : `\nAll good — ${passes} checks passed.`);
process.exit(fails ? 1 : 0);
