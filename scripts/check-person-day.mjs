#!/usr/bin/env node
// Checks a grown-up's day (lib/kiosk/personDay.ts) and how check-offs merge across devices
// (applyPull in lib/kiosk/sync.ts, migration 0096):
//   node scripts/check-person-day.mjs
// 1. The order of the day: what's open now comes first, then what's overdue, then anything, then later.
// 2. The merge: the server's list + what this wall hasn't sent yet. One un-marked on a phone comes
//    off; chores and other days are never touched; every device shows the server's times.

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://localhost";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= "anon";
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const P = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/personDay.ts").href);
const S = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/sync.ts").href);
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

const TZ = "America/New_York";
const JUNE = "p-june";
const day = T.dayKeyInTz(Date.now(), TZ);
const at = (hhmm, d = day) => new Date(T.wallTimeToUtcMs(`${d}T${hhmm}`, TZ)).toISOString();
const yesterday = T.dayKeyInTz(Date.now() - 86_400_000, TZ);

const step = (id, routine_id, order_index, label) => ({ id, routine_id, order_index, label, icon: null, photo_url: null, step_type: "task", reward_points: 0, start_time: null, duration_min: null });
const routine = (id, name, start, end, n) => ({ id, child_id: null, person_id: JUNE, name, type: "schedule", active: true, sort_order: n, start_time: start, end_time: end, days_of_week: null });
function state(over = {}) {
  const now = new Date().toISOString();
  return {
    deviceSecret: "x",
    householdId: "h",
    kind: "wall",
    pinHash: null,
    lastSync: now,
    trustedAt: Date.now(),
    lastTrustedDay: day,
    points: {},
    progress: {},
    personProgress: {},
    streaks: {},
    outbox: [],
    snapshot: {
      household: { id: "h", name: "June's home", plus_active: false, parent_pin_set: false, settings: { timezone: TZ } },
      children: [],
      people: [{ id: JUNE, name: "June", avatar: null, photo_url: null, color: "#2F8F86", role: "grandparent", settings: null, sort_order: 0 }],
      routines: [routine("r1", "Morning", "07:00", "10:30", 0), routine("r2", "Afternoon", "13:00", "15:00", 1), routine("r3", "Evening", "18:00", "21:00", 2), routine("r4", "Any time", null, null, 3)],
      steps: [step("m1", "r1", 0, "Morning pills"), step("m2", "r1", 1, "Breakfast"), step("a1", "r2", 0, "Lunch"), step("a2", "r2", 1, "Afternoon pills"), step("e1", "r3", 0, "Dinner"), step("x1", "r4", 0, "Call Sarah")],
      chores: [{ id: "c1", child_id: null, assignee_ids: [JUNE], assign_mode: "each", title: "Water the plants", icon: null, points: 0, days_of_week: null, rotation_member_ids: null, active: true, sort_order: 0 }],
      chore_completions: [],
      rewards: [],
      calm_tools: [],
      server_time: now,
    },
    ...over,
  };
}
const nowAt = (hhmm) => T.wallTimeToUtcMs(`${day}T${hhmm}`, TZ);

// ── 1. The order of the day ───────────────────────────────────────────────────
{
  const s = state();
  const d = P.personDay(s, JUNE, nowAt("08:00"));
  eq("8 AM: the morning is open, so its first step is next", [d.next?.item.label, d.next?.group.phase, d.next?.group.hint], ["Morning pills", "now", "until 10:30 AM"]);
  eq("the day reads in order of time, chores last", d.groups.map((g) => g.title), ["Morning", "Afternoon", "Evening", "Any time", "Chores"]);
  eq("7 things in all", [d.total, d.done], [7, 0]);
}
{
  const s = state({ personProgress: { [JUNE]: { date: day, completed: ["m1"] } }, doneAt: { day, at: { [`${JUNE}:m1`]: at("08:12") } } });
  const d = P.personDay(s, JUNE, nowAt("08:30"));
  eq("after the pills, breakfast is next", d.next?.item.label, "Breakfast");
  eq("the last thing done, and when", [d.last?.label, d.last?.at], ["Morning pills", at("08:12")]);
}
{
  // The wall stamps "…Z"; the server answers "…-05:00". The last thing done is the latest INSTANT.
  const zone = (iso) => iso.replace(/\.\d+Z$/, "").replace(/T(\d\d)/, (_, h) => `T${String((Number(h) + 19) % 24).padStart(2, "0")}`) + "-05:00";
  const early = at("08:12");
  const late = zone(at("08:40"));
  const s = state({ personProgress: { [JUNE]: { date: day, completed: ["m1", "m2"] } }, doneAt: { day, at: { [`${JUNE}:m1`]: early, [`${JUNE}:m2`]: late } } });
  eq("the same instant, written the server's way", Date.parse(late), Date.parse(at("08:40")));
  eq("last done is by the instant, however it's written", P.personDay(s, JUNE, nowAt("09:00")).last?.label, "Breakfast");
}
{
  const s = state({ personProgress: { [JUNE]: { date: day, completed: ["m1"] } } });
  const d = P.personDay(s, JUNE, nowAt("11:30"));
  eq("11:30: breakfast is overdue, and that's what comes first", [d.next?.item.label, d.next?.group.phase, d.next?.group.hint], ["Breakfast", "late", "was due by 10:30 AM"]);
  const d2 = P.personDay(s, JUNE, nowAt("13:30"));
  eq("1:30 PM: what's open now beats what's overdue", [d2.next?.item.label, d2.next?.group.phase], ["Lunch", "now"]);
}
{
  const s = state({ personProgress: { [JUNE]: { date: day, completed: ["m1", "m2", "x1", "c1"] } } });
  const d = P.personDay(s, JUNE, nowAt("11:00"));
  eq("nothing open or overdue: the next thing is later today", [d.next?.item.label, d.next?.group.phase, d.next?.group.hint], ["Lunch", "later", "starts at 1:00 PM"]);
  eq("a finished morning has no warning", d.groups[0].hint, null);
}
{
  const s = state({ personProgress: { [JUNE]: { date: yesterday, completed: ["m1", "m2"] } } });
  eq("yesterday's check-offs don't count today", P.personDay(s, JUNE, nowAt("08:00")).done, 0);
  eq("an open routine wakes the wall", P.openPersonRoutines(s, nowAt("08:00")), [`${JUNE}:r1`]);
  eq("nothing's open at noon", P.openPersonRoutines(s, nowAt("12:00")), []);
}

// ── 2. Check-offs from every device ───────────────────────────────────────────
const pull = (s, person_completions, more = {}) => S.applyPull(s, { ...s.snapshot, person_completions, server_time: new Date().toISOString(), ...more });
{
  const next = pull(state(), [{ person_id: JUNE, step_id: "m1", at: at("08:12") }]);
  eq("one marked on a phone shows on the wall", next.personProgress[JUNE], { date: day, completed: ["m1"] });
  eq("with the time it was done", P.doneTime(next, JUNE, "m1"), at("08:12"));
}
{
  // The wall had m1 (sent earlier) and m2 (not sent yet). The phone un-marked m1.
  const s = state({
    personProgress: { [JUNE]: { date: day, completed: ["m1", "m2", "c1"] } },
    doneAt: { day, at: { [`${JUNE}:m1`]: at("08:12"), [`${JUNE}:m2`]: at("08:40") } },
    outbox: [{ kind: "person_completion", op_id: `person:${JUNE}:step:m2:${day}`, person_id: JUNE, step_id: "m2", created_at: at("08:40") }],
  });
  const next = pull(s, []);
  eq("un-marked on the phone: it comes off; the unsent one and the chore stay", next.personProgress[JUNE].completed, ["m2", "c1"]);
  eq("and its time goes with it", [P.doneTime(next, JUNE, "m1"), P.doneTime(next, JUNE, "m2")], [null, at("08:40")]);
}
{
  const s = state({ personProgress: { [JUNE]: { date: day, completed: ["m1"] } }, doneAt: { day, at: { [`${JUNE}:m1`]: at("08:20") } } });
  const next = pull(s, [{ person_id: JUNE, step_id: "m1", at: at("08:12") }, { person_id: JUNE, step_id: "a1", at: at("12:40", yesterday) }]);
  eq("the server's time is the one every device shows", P.doneTime(next, JUNE, "m1"), at("08:12"));
  eq("yesterday's rows are ignored", next.personProgress[JUNE].completed, ["m1"]);
}
{
  // An older server (no key at all) changes nothing.
  const s = state({ personProgress: { [JUNE]: { date: day, completed: ["m1"] } } });
  const snap = { ...s.snapshot, server_time: new Date().toISOString() };
  eq("no list from the server: the wall keeps what it has", S.applyPull(s, snap).personProgress[JUNE].completed, ["m1"]);
}
{
  const s = state();
  const next = pull(s, [], { chore_completions: [{ id: "cc1", chore_id: "c1", member_id: JUNE, day, points: 0, created_at: at("09:05") }] });
  eq("a grown-up's chore: done, with its time", [next.personProgress[JUNE].completed, P.doneTime(next, JUNE, "c1")], [["c1"], at("09:05")]);
}

console.log(fails ? `\n${fails} failed, ${passes} passed.` : `\nAll good — ${passes} checks passed.`);
process.exit(fails ? 1 : 0);
