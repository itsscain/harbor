#!/usr/bin/env node
// Harbor 3 · P2b-2 — checks the Google Calendar ⇄ Harbor mapping (lib/google/map.ts) against fixtures:
//   node scripts/check-google.mjs
// All-day dates in the family zone (the old sync put them a day early), zones kept on timed events,
// series + changed/cancelled dates, EXDATE in any form, HTML descriptions, Harbor → Google bodies,
// and the round trip: an event read from Google and sent straight back must change NOTHING there.
// (The sync/push orchestration was checked end-to-end against the database with a fake Google; this
// file is the fast, no-network part to run after touching lib/google.)

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const M = await jiti.import(pathToFileURL(ROOT + "/lib/google/map.ts").href);

let fails = 0;
const eq = (name, got, want) => {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) {
    fails++;
    console.log("FAIL", name, "\n   got ", g, "\n   want", w);
  } else console.log("ok  ", name);
};

const NY = "America/New_York";
const items = [
  { id: "xmas", etag: '"1"', summary: "Christmas", start: { date: "2026-12-25" }, end: { date: "2026-12-26" } },
  { id: "trip", summary: "Trip", start: { date: "2026-12-24" }, end: { date: "2026-12-27" } },
  { id: "dent", summary: "Dentist", description: "<b>Bring</b> the form<br>and water &amp; snacks", location: "Main St", visibility: "private",
    start: { dateTime: "2026-12-08T10:00:00-06:00", timeZone: "America/Chicago" }, end: { dateTime: "2026-12-08T11:00:00-06:00", timeZone: "America/Chicago" } },
  { id: "swim", summary: "Swim", recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=TU", "EXDATE;TZID=America/Chicago:20261215T100000"],
    start: { dateTime: "2026-12-01T10:00:00-06:00", timeZone: "America/Chicago" }, end: { dateTime: "2026-12-01T11:00:00-06:00", timeZone: "America/Chicago" },
    extendedProperties: { private: { harborId: "11111111-2222-3333-4444-555555555555" } } },
  { id: "swim_20261222T160000Z", recurringEventId: "swim", summary: "Swim (late)", originalStartTime: { dateTime: "2026-12-22T10:00:00-06:00", timeZone: "America/Chicago" },
    start: { dateTime: "2026-12-22T12:00:00-06:00", timeZone: "America/Chicago" }, end: { dateTime: "2026-12-22T13:00:00-06:00", timeZone: "America/Chicago" } },
  { id: "swim_20261229T160000Z", recurringEventId: "swim", status: "cancelled", originalStartTime: { dateTime: "2026-12-29T10:00:00-06:00", timeZone: "America/Chicago" } },
  { id: "late", summary: "LA call", recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=TU", "EXDATE:20261230T030000Z"],
    start: { dateTime: "2026-12-22T19:00:00-08:00", timeZone: "America/Los_Angeles" }, end: { dateTime: "2026-12-22T20:00:00-08:00", timeZone: "America/Los_Angeles" } },
  { id: "late_x", recurringEventId: "late", summary: "LA call (moved)", originalStartTime: { dateTime: "2027-01-05T19:00:00-08:00", timeZone: "America/Los_Angeles" },
    start: { dateTime: "2027-01-06T19:00:00-08:00" }, end: { dateTime: "2027-01-06T20:00:00-08:00" } },
  { id: "gone", status: "cancelled" },
  { id: "wl", eventType: "workingLocation", summary: "Home", start: { date: "2026-12-08" }, end: { date: "2026-12-09" } },
  { id: "zero", summary: "Reminder", start: { dateTime: "2026-12-09T09:00:00-05:00" }, end: { dateTime: "2026-12-09T09:00:00-05:00" } },
];

const full = M.googleToRows(items, { familyTz: NY, calendarTz: NY, full: true });
const by = Object.fromEntries(full.rows.map((r) => [r.uid, r]));
eq("all-day starts at family midnight (not UTC)", [by.xmas.starts_at, by.xmas.ends_at, by.xmas.all_day, by.xmas.tzid], ["2026-12-25T05:00:00.000Z", "2026-12-26T05:00:00.000Z", true, null]);
eq("multi-day all-day", [by.trip.starts_at, by.trip.ends_at], ["2026-12-24T05:00:00.000Z", "2026-12-27T05:00:00.000Z"]);
eq("timed keeps its zone", [by.dent.starts_at, by.dent.tzid, by.dent.private], ["2026-12-08T16:00:00.000Z", "America/Chicago", true]);
eq("html description → text", by.dent.notes, "Bring the form\nand water & snacks");
eq("series rule + EXDATE + folded cancelled date", [by.swim.rrule, by.swim.exdates, by.swim.harbor_id, by.swim.exdates_merge], ["FREQ=WEEKLY;BYDAY=TU", ["2026-12-15", "2026-12-29"], "11111111-2222-3333-4444-555555555555", undefined]);
eq("moved date names its series + original date", [by["swim_20261222T160000Z"].parent_uid, by["swim_20261222T160000Z"].recurrence_id, by["swim_20261222T160000Z"].starts_at], ["swim", "2026-12-22", "2026-12-22T18:00:00.000Z"]);
eq("UTC EXDATE read in the series' zone (LA evening)", by.late.exdates, ["2026-12-29"]);
eq("instance original date in its zone, not UTC", by.late_x.recurrence_id, "2027-01-05");
eq("cancelled one-off → cancel", full.cancels, [{ uid: "gone" }]);
eq("working-location skipped", by.wl, undefined);
eq("zero-length event gets an hour", by.zero.ends_at, "2026-12-09T15:00:00.000Z");
eq("masters before moved dates", full.rows.findIndex((r) => r.recurrence_id) > full.rows.findIndex((r) => r.uid === "late"), true);
eq("seen = every row uid", full.seen.length, full.rows.length);

const inc = M.googleToRows(items, { familyTz: NY, calendarTz: NY, full: false });
const ib = Object.fromEntries(inc.rows.map((r) => [r.uid, r]));
eq("incremental: skipped dates merge", [ib.swim.exdates, ib.swim.exdates_merge], [["2026-12-15"], true]);
eq("incremental: cancelled date is its own cancel", inc.cancels.find((c) => c.parent_uid), { uid: "swim_20261229T160000Z", parent_uid: "swim", date: "2026-12-29" });

// Harbor → Google
const toPush = (r, extra = {}) => ({ id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", title: r.title, notes: r.notes, location: r.location, starts_at: r.starts_at, ends_at: r.ends_at, all_day: r.all_day, rrule: r.rrule ?? null, exdates: r.exdates ?? [], tzid: r.tzid, is_private: r.private, recurrence_parent_id: null, ...extra });
const gx = M.harborToGoogle(toPush(by.xmas), NY);
eq("all-day to Google (NY)", [gx.start, gx.end], [{ date: "2026-12-25" }, { date: "2026-12-26" }]);
const berlin = M.harborToGoogle({ id: "x", title: "Xmas", notes: null, location: null, starts_at: "2026-12-24T23:00:00.000Z", ends_at: "2026-12-25T23:00:00.000Z", all_day: true, rrule: null, exdates: [], tzid: null, is_private: false, recurrence_parent_id: null }, "Europe/Berlin");
eq("all-day to Google east of UTC (old bug: a day early)", [berlin.start, berlin.end], [{ date: "2026-12-25" }, { date: "2026-12-26" }]);
const gs = M.harborToGoogle(toPush(by.swim), NY);
eq("series to Google", gs.recurrence, ["RRULE:FREQ=WEEKLY;BYDAY=TU", "EXDATE;TZID=America/Chicago:20261215T100000,20261229T100000"]);
eq("timed carries its zone", gs.start, { dateTime: "2026-12-01T16:00:00.000Z", timeZone: "America/Chicago" });
const gi = M.harborToGoogle(toPush(by["swim_20261222T160000Z"], { recurrence_parent_id: "p" }), NY);
eq("a moved date has no recurrence", gi.recurrence, undefined);

// Round trip: Google → Harbor → Google changes nothing.
const orig = Object.fromEntries(items.map((i) => [i.id, i]));
for (const id of ["xmas", "trip", "dent", "late"]) {
  eq(`round trip ${id} = no change`, M.diffForGoogle(M.harborToGoogle(toPush(by[id]), NY), orig[id], NY), {});
}
// The series round trip carries the folded cancelled date as an EXDATE — that's a real (harmless) difference.
const swimDiff = M.diffForGoogle(M.harborToGoogle(toPush(by.swim, { exdates: ["2026-12-15"] }), NY), orig.swim, NY);
eq("round trip swim (same skipped dates) = no change", swimDiff, {});
const titleOnly = M.diffForGoogle(M.harborToGoogle(toPush(by.dent, { title: "Dentist 2" }), NY), orig.dent, NY);
eq("title edit sends only the title (rich description kept)", Object.keys(titleOnly), ["summary"]);
const moved = M.diffForGoogle(M.harborToGoogle(toPush(by.dent, { starts_at: "2026-12-08T17:00:00.000Z", ends_at: "2026-12-08T18:00:00.000Z" }), NY), orig.dent, NY);
eq("time edit sends start+end only", Object.keys(moved).sort(), ["end", "start"]);
eq("restoring a cancelled event", M.diffForGoogle(M.harborToGoogle(toPush(by.xmas), NY), { ...orig.xmas, status: "cancelled" }, NY), { status: "confirmed" });
const unrepeat = M.diffForGoogle(M.harborToGoogle(toPush(by.swim, { rrule: null, exdates: [] }), NY), orig.swim, NY);
eq("turning a repeat off clears recurrence", unrepeat.recurrence, []);

console.log(fails ? `\n${fails} FAILED` : "\nAll mapping checks passed.");
process.exit(fails ? 1 : 0);
