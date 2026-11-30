#!/usr/bin/env node
// Harbor 3 — checks the calendar engine (lib/calendar/rrule.ts + expand.ts).
//   node scripts/check-calendar.mjs          → fixtures + 400 random rules vs ical.js
//   node scripts/check-calendar.mjs 5000     → more random rules
// 1. Known answers worked out by hand (Thanksgiving, last weekday of the month, leap days,
//    COUNT/UNTIL, DTSTART off-rule, every-other-week…).
// 2. Real instants across both DST changes, all-day spans, skipped dates and moved dates.
// 3. Random rules expanded by our engine AND by ical.js (the reference iCalendar library) —
//    every date must match.

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ICAL from "ical.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const R = await jiti.import(pathToFileURL(ROOT + "/lib/calendar/rrule.ts").href);
const X = await jiti.import(pathToFileURL(ROOT + "/lib/calendar/expand.ts").href);

let fails = 0;
let passes = 0;
const fail = (msg) => {
  fails++;
  console.log("FAIL " + msg);
};
const eq = (name, got, want) => {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g === w) passes++;
  else fail(`${name}\n     got  ${g}\n     want ${w}`);
};

// ── 1. Known answers (dates only) ───────────────────────────────────────────
function days(rruleText, startKey, fromKey, toKey) {
  const rule = R.parseRRule(rruleText);
  if (!rule) return ["<unparseable>"];
  let untilDay = null;
  if (rule.until && "date" in rule.until) untilDay = R.dayNumOfKey(rule.until.date);
  return R.expandDays(rule, R.dayNumOfKey(startKey), {
    from: R.dayNumOfKey(fromKey),
    to: R.dayNumOfKey(toKey),
    untilDay,
  }).map(R.keyOfDay);
}

eq("Thanksgiving (4th Thursday of November)", days("FREQ=YEARLY;BYMONTH=11;BYDAY=4TH", "2025-11-27", "2025-01-01", "2028-12-31"), [
  "2025-11-27",
  "2026-11-26",
  "2027-11-25",
  "2028-11-23",
]);
eq("2nd Tuesday monthly", days("FREQ=MONTHLY;BYDAY=2TU", "2026-01-13", "2026-01-01", "2026-04-30"), ["2026-01-13", "2026-02-10", "2026-03-10", "2026-04-14"]);
eq("last Friday monthly", days("FREQ=MONTHLY;BYDAY=-1FR", "2026-01-30", "2026-01-01", "2026-04-30"), ["2026-01-30", "2026-02-27", "2026-03-27", "2026-04-24"]);
eq("last weekday of the month", days("FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1", "2026-01-30", "2026-01-01", "2026-05-31"), [
  "2026-01-30",
  "2026-02-27",
  "2026-03-31",
  "2026-04-30",
  "2026-05-29",
]);
eq("every other week Mon + Wed", days("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE", "2026-11-30", "2026-11-01", "2026-12-31"), [
  "2026-11-30",
  "2026-12-02",
  "2026-12-14",
  "2026-12-16",
  "2026-12-28",
  "2026-12-30",
]);
eq("monthly on the 31st skips short months", days("FREQ=MONTHLY", "2026-01-31", "2026-01-01", "2026-08-31"), ["2026-01-31", "2026-03-31", "2026-05-31", "2026-07-31", "2026-08-31"]);
eq("COUNT=3", days("FREQ=DAILY;COUNT=3", "2026-12-01", "2026-11-01", "2026-12-31"), ["2026-12-01", "2026-12-02", "2026-12-03"]);
eq("UNTIL is inclusive", days("FREQ=WEEKLY;UNTIL=20261222", "2026-12-01", "2026-11-01", "2027-01-31"), ["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"]);
eq("Feb 29 yearly only in leap years", days("FREQ=YEARLY", "2024-02-29", "2024-01-01", "2032-12-31"), ["2024-02-29", "2028-02-29", "2032-02-29"]);
eq("an off-rule start isn't an occurrence", days("FREQ=WEEKLY;BYDAY=MO", "2026-12-02", "2026-11-01", "2026-12-15"), ["2026-12-07", "2026-12-14"]);
eq("COUNT counts only real occurrences", days("FREQ=WEEKLY;BYDAY=MO;COUNT=2", "2026-12-02", "2026-11-01", "2027-01-31"), ["2026-12-07", "2026-12-14"]);
eq("weekdays", days("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "2026-12-03", "2026-12-01", "2026-12-09"), ["2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09"]);
eq("range far after start (fast-forward)", days("FREQ=DAILY;INTERVAL=3", "2020-01-01", "2026-12-01", "2026-12-07"), ["2026-12-01", "2026-12-04", "2026-12-07"]);
eq("weekly fast-forward", days("FREQ=WEEKLY;INTERVAL=2;BYDAY=TU", "2020-01-07", "2026-12-01", "2026-12-31"), ["2026-12-01", "2026-12-15", "2026-12-29"]);
eq("legacy weekly:1,3", R.formatRRule(R.legacyToRRule("weekly:1,3")), "FREQ=WEEKLY;BYDAY=MO,WE");
eq("format/parse round trip", R.formatRRule(R.parseRRule("RRULE:FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20271231")), "FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20271231");
eq("describe", R.describeRRule(R.parseRRule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE")), "Every other week on Mon, Wed");
eq("describe monthly ordinal", R.describeRRule(R.parseRRule("FREQ=MONTHLY;BYDAY=2TU")), "Every month on the second Tuesday");

// ── 2. Real instants: DST, all-day spans, skipped + moved dates ─────────────
const NY = "America/New_York";
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
const ev = (id, extra) => ({ id, starts_at: "", ends_at: null, all_day: false, ...extra });

{
  // Weekly 9:00 AM through spring-forward (Mar 8 2026): stays 9:00 local → 14:00Z then 13:00Z.
  const e = ev("dst1", { starts_at: "2026-03-01T14:00:00Z", ends_at: "2026-03-01T15:00:00Z", rrule: "FREQ=WEEKLY" });
  const o = X.eventsInRange([e], "2026-03-01", "2026-03-15", NY);
  eq("9:00 across spring-forward", o.map((x) => iso(x.startMs)), ["2026-03-01T14:00Z", "2026-03-08T13:00Z", "2026-03-15T13:00Z"]);
  eq("…an hour long each time", o.map((x) => (x.endMs - x.startMs) / 60000), [60, 60, 60]);
}
{
  // Weekly 9:00 AM through fall-back (Nov 1 2026): 13:00Z then 14:00Z.
  const e = ev("dst2", { starts_at: "2026-10-25T13:00:00Z", rrule: "FREQ=WEEKLY" });
  const o = X.eventsInRange([e], "2026-10-25", "2026-11-08", NY);
  eq("9:00 across fall-back", o.map((x) => iso(x.startMs)), ["2026-10-25T13:00Z", "2026-11-01T14:00Z", "2026-11-08T14:00Z"]);
}
{
  // All-day, two days (Dec 24–25): stored as family midnights, end exclusive.
  const e = ev("ad", { all_day: true, starts_at: "2026-12-24T05:00:00Z", ends_at: "2026-12-26T05:00:00Z" });
  const o = X.eventsInRange([e], "2026-12-20", "2026-12-31", NY);
  eq("two-day all-day span", o.map((x) => [x.startKey, x.endKey]), [["2026-12-24", "2026-12-25"]]);
  eq("…touches Dec 25", X.occurrencesOnDay([e], "2026-12-25", NY).length, 1);
  eq("…not Dec 26", X.occurrencesOnDay([e], "2026-12-26", NY).length, 0);
}
{
  // A series with a skipped date and a moved date.
  const master = ev("m", { starts_at: "2026-11-30T21:00:00Z", ends_at: "2026-11-30T22:00:00Z", rrule: "FREQ=WEEKLY", exdates: ["2026-12-14"] });
  const moved = ev("m-dec7", { starts_at: "2026-12-08T15:00:00Z", ends_at: "2026-12-08T16:00:00Z", recurrence_parent_id: "m", recurrence_date: "2026-12-07" });
  const o = X.eventsInRange([master, moved], "2026-12-01", "2026-12-31", NY);
  eq("skipped + moved dates", o.map((x) => x.key), ["m-dec7", "m:2026-12-21", "m:2026-12-28"]);
  const gone = X.eventsInRange([{ ...master, deleted_at: "2026-12-01T00:00:00Z" }, moved], "2026-12-01", "2026-12-31", NY);
  eq("a deleted series takes its moved dates with it", gone.length, 0);
}
{
  // Overnight timed event: 23:00–01:00 touches two days; spanOnDay splits it.
  const e = ev("late", { starts_at: "2026-12-05T04:00:00Z", ends_at: "2026-12-05T06:00:00Z" }); // Dec 4 23:00–Dec 5 01:00 NY
  const [o] = X.eventsInRange([e], "2026-12-04", "2026-12-05", NY);
  eq("overnight covers two days", [o.startKey, o.endKey], ["2026-12-04", "2026-12-05"]);
  eq("…first day's span", X.spanOnDay(o, "2026-12-04", NY), { start: 1380, end: 1440 });
  eq("…second day's span", X.spanOnDay(o, "2026-12-05", NY), { start: 0, end: 60 });
}
{
  // Legacy words still work for rows the old wall wrote.
  const e = ev("leg", { starts_at: "2026-12-01T17:00:00Z", recurrence_rule: "weekly:2,4" });
  eq("legacy weekly:2,4", X.eventsInRange([e], "2026-12-01", "2026-12-10", NY).map((x) => x.startKey), ["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10"]);
}
{
  // A timed UNTIL stops the series at its instant.
  const e = ev("u", { starts_at: "2026-12-01T14:00:00Z", rrule: "FREQ=DAILY;UNTIL=20261203T140000Z" });
  eq("timed UNTIL", X.eventsInRange([e], "2026-12-01", "2026-12-10", NY).map((x) => x.startKey), ["2026-12-01", "2026-12-02", "2026-12-03"]);
}

// ── 3. Random rules vs ical.js ───────────────────────────────────────────────
let seed = 20261130;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function randomRule(startKey) {
  const freq = pick(["DAILY", "WEEKLY", "WEEKLY", "MONTHLY", "MONTHLY", "YEARLY"]);
  const parts = [`FREQ=${freq}`];
  if (rnd() < 0.4) parts.push(`INTERVAL=${1 + Math.floor(rnd() * 3)}`);
  if (freq === "WEEKLY" && rnd() < 0.7) {
    const set = CODES.filter(() => rnd() < 0.35);
    if (set.length) parts.push(`BYDAY=${set.join(",")}`);
  }
  if (freq === "MONTHLY") {
    const r = rnd();
    if (r < 0.35) parts.push(`BYDAY=${pick(["1", "2", "3", "4", "-1", "-2"])}${pick(CODES)}`);
    else if (r < 0.55) parts.push(`BYMONTHDAY=${pick([1, 5, 15, 28, 29, 30, 31, -1, -2])}`);
    else if (r < 0.7) parts.push(`BYDAY=MO,TU,WE,TH,FR;BYSETPOS=${pick([1, -1, 2])}`);
  }
  if (freq === "YEARLY" && rnd() < 0.5) {
    parts.push(`BYMONTH=${1 + Math.floor(rnd() * 12)}`);
    if (rnd() < 0.5) parts.push(`BYDAY=${pick(["1", "2", "3", "4", "-1"])}${pick(CODES)}`);
  }
  const end = rnd();
  if (end < 0.25) parts.push(`COUNT=${1 + Math.floor(rnd() * 15)}`);
  else if (end < 0.45) {
    const u = R.keyOfDay(R.dayNumOfKey(startKey) + 20 + Math.floor(rnd() * 500));
    parts.push(`UNTIL=${u.replace(/-/g, "")}`);
  }
  return parts.join(";");
}

function icalDays(rruleText, startKey, fromKey, toKey) {
  const recur = ICAL.Recur.fromString(rruleText);
  const dtstart = ICAL.Time.fromDateString(startKey);
  const it = recur.iterator(dtstart);
  const out = [];
  const to = ICAL.Time.fromDateString(toKey);
  let n;
  let guard = 0;
  while ((n = it.next()) && guard++ < 50_000) {
    if (n.compare(to) > 0) break;
    const k = n.toString().slice(0, 10);
    if (k >= fromKey) out.push(k);
  }
  return out;
}

const N = Number(process.argv[2]) || 400;
let compared = 0;
for (let i = 0; i < N; i++) {
  const start = R.keyOfDay(R.dayNumOfKey("2025-01-01") + Math.floor(rnd() * 900));
  const text = randomRule(start);
  const from = R.keyOfDay(R.dayNumOfKey(start) + Math.floor(rnd() * 300) - 30);
  const to = R.keyOfDay(R.dayNumOfKey(from) + 60 + Math.floor(rnd() * 400));
  let want;
  try {
    want = icalDays(text, start, from, to);
  } catch {
    continue; // a rule ical.js won't take — skip
  }
  const got = days(text, start, from, to);
  compared++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    fail(`vs ical.js: ${text} from ${start} in [${from}, ${to}]\n     ours ${JSON.stringify(got.slice(0, 12))}${got.length > 12 ? "…" : ""} (${got.length})\n     ical ${JSON.stringify(want.slice(0, 12))}${want.length > 12 ? "…" : ""} (${want.length})`);
    if (fails > 25) break;
  } else passes++;
}

console.log(`\nrandom rules compared with ical.js: ${compared}`);
console.log(fails ? `\n${fails} problem(s), ${passes} checks passed.` : `\nAll good — ${passes} checks passed.`);
process.exit(fails ? 1 : 0);
