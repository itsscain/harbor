#!/usr/bin/env node
// Checks a grown-up's day (lib/kiosk/personDay.ts) and how check-offs merge across devices
// (applyPull in lib/kiosk/sync.ts, migration 0096):
//   node scripts/check-person-day.mjs
// 1. The order of the day: what's open now comes first, then what's overdue, then anything, then later.
// 2. The merge: the server's list + what this wall hasn't sent yet. One un-marked on a phone comes
//    off; chores and other days are never touched; every device shows the server's times.
// 3. Running late (lib/late.ts): whose routines Harbor tells the grown-ups about, when a routine
//    counts, when it's news, and the words.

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
const L = await jiti.import(pathToFileURL(ROOT + "/lib/late.ts").href);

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

// ── 3. Running late ────────────────────────────────────────────────────────────────────────
{
  eq("one rule for where a routine's time stands", [P.routinePhase(420, 540, 400), P.routinePhase(420, 540, 420), P.routinePhase(420, 540, 539), P.routinePhase(420, 540, 540), P.routinePhase(null, null, 600), P.routinePhase(600, null, 500), P.routinePhase(600, 600, 700)], ["later", "now", "now", "late", "any", "later", "any"]);

  // Who is watched: a grown-up's choice first; otherwise a grandparent or the simpler screen.
  eq("a grandparent: on until someone says otherwise", L.lateAlertOn({ role: "grandparent", settings: null }), true);
  eq("the larger, simpler screen: on", L.lateAlertOn({ role: "parent", settings: { easy: true } }), true);
  eq("a parent: off", L.lateAlertOn({ role: "parent", settings: {} }), false);
  eq("a caregiver or an older sibling: off", [L.lateAlertOn({ role: "caregiver", settings: {} }), L.lateAlertOn({ role: "sibling" })], [false, false]);
  eq("switched off for a grandparent: off", L.lateAlertOn({ role: "grandparent", settings: { lateAlert: false, easy: true } }), false);
  eq("switched on for a parent: on", L.lateAlertOn({ role: "parent", settings: { lateAlert: true } }), true);

  // Whose steps take a press and hold on the wall: a choice first; else anyone watched, in a home with kids.
  eq("a grandparent in a home with kids: a hold", L.holdToCheckOn({ role: "grandparent", settings: {} }, 2), true);
  eq("a grandparent living alone: a tap", L.holdToCheckOn({ role: "grandparent", settings: {} }, 0), false);
  eq("a parent with kids: a tap", L.holdToCheckOn({ role: "parent", settings: {} }, 3), false);
  eq("a parent the family asked to be told about: a hold", L.holdToCheckOn({ role: "parent", settings: { lateAlert: true } }, 1), true);
  eq("switched off: a tap; switched on: a hold, kids or not", [L.holdToCheckOn({ role: "grandparent", settings: { holdToCheck: false } }, 2), L.holdToCheckOn({ role: "parent", settings: { holdToCheck: true } }, 0)], [false, true]);

  const pills = { id: "r1", name: "Morning pills", start_time: "07:00:00", end_time: "09:00:00", steps: [{ id: "s2", label: "Breakfast", order_index: 1 }, { id: "s1", label: "Take pills", order_index: 0 }, { id: "s3", label: "Water", order_index: 2 }] };
  const walk = { id: "r2", name: "Walk", start_time: null, end_time: null, steps: [{ id: "w1", label: "Around the block", order_index: 0 }] };
  const evening = { id: "r3", name: "Evening", start_time: "20:00", end_time: "23:50", steps: [{ id: "e1", label: "Lock the door", order_index: 0 }] };
  const none = new Set();
  const st = (routines, done, hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    return L.routineStanding(routines, done, h * 60 + m);
  };
  eq("its time is still open: not late", st([pills], none, "08:59").late, []);
  eq("the minute its time passes: late, by 0", st([pills], none, "09:00").late.map((f) => [f.routineName, f.due, f.lateMin, f.total]), [["Morning pills", "09:00", 0, 3]]);
  eq("…but not news yet (they may be finishing)", st([pills], none, "09:04").late.map(L.lateIsNews), [false]);
  eq("five minutes on: news", st([pills], none, "09:05").late.map(L.lateIsNews), [true]);
  eq("still news just under two hours on", st([pills], none, "10:59").late.map(L.lateIsNews), [true]);
  eq("two hours on: no longer news", st([pills], none, "11:00").late.map(L.lateIsNews), [false]);
  eq("what's still to do, in the routine's order", st([pills], new Set(["s2"]), "09:15").late[0].open.map((s) => s.label), ["Take pills", "Water"]);
  eq("every step done: finished, never late", st([pills], new Set(["s1", "s2", "s3"]), "09:15"), { late: [], finished: ["r1"] });
  eq("a routine with no set time is never late", st([walk], none, "23:00"), { late: [], finished: [] });
  eq("…though it can be finished", st([walk], new Set(["w1"]), "09:00").finished, ["r2"]);
  eq("a routine with no steps is nothing at all", st([{ ...pills, steps: [] }], none, "12:00"), { late: [], finished: [] });
  // 12:10 AM, asked about yesterday: 20 minutes past an 11:50 PM routine.
  eq("just after midnight, yesterday's late-night routine still counts", L.routineStanding([evening], none, 1440 + 10).late.map((f) => [f.lateMin, L.lateIsNews(f)]), [[20, true]]);

  const three = st([pills], none, "09:15").late[0];
  eq("the words, to whoever looks after them", L.lateWords("June", three), { title: "June: Morning pills is past its time", body: "Due by 9:00 AM. Still to do: Take pills, Breakfast and 1 more." });
  eq("two left", L.lateWords("June", st([pills], new Set(["s1"]), "09:15").late[0]).body, "Due by 9:00 AM. Still to do: Breakfast and Water.");
  eq("one left, on their own phone", L.lateWords(null, st([pills], new Set(["s1", "s2"]), "09:15").late[0]), { title: "Morning pills is past its time", body: "Due by 9:00 AM. Still to do: Water." });
  eq("a wall that has gone quiet is said", L.lateWords("June", st([pills], new Set(["s1", "s2"]), "09:15").late[0], "at 7:42 AM").body, "Due by 9:00 AM. Still to do: Water. The wall last checked in at 7:42 AM, so a check-off there may not have reached Harbor yet.");
  eq("…and when it gets done", [L.doneWords("June", "Morning pills", "9:42 AM"), L.doneWords(null, "Morning pills", null)], [{ title: "June: Morning pills is done", body: "Finished at 9:42 AM." }, { title: "Morning pills is done", body: "Every step is checked off." }]);
  const said = JSON.stringify([L.lateWords("June", three, "at 7:42 AM"), L.doneWords("June", "Morning pills", "9:42 AM")]);
  eq("no emoji in any of it", /\p{Extended_Pictographic}/u.test(said), false);
}

console.log(fails ? `\n${fails} failed, ${passes} passed.` : `\nAll good — ${passes} checks passed.`);
process.exit(fails ? 1 : 0);
