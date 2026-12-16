#!/usr/bin/env node
// Checks the rules behind the wall's Today board (lib/kiosk/crew.ts):
//   node scripts/check-today.mjs
// 1. The lane: where each kid's boat sits (further along is never behind, level boats sit
//    together, nobody leaves the lane) and where the water's edge is.
// 2. The crew's run of days: the days every kid's own run shares.
// 3. What a kid is saving for.
// 4. A kid's spot: the chores that are theirs to tick there, ones anyone can take, a check that
//    isn't saved yet, a routine to catch up on, the next one to open.

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://localhost";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= "anon";
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const C = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/crew.ts").href);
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
const ok = (name, cond) => eq(name, !!cond, true);

// ── 1. The lane ──────────────────────────────────────────────────────────────
{
  eq("nobody: nothing", C.lanePlaces([]), []);
  eq("one boat is where its share puts it", C.lanePlaces([0.5]), [0.5]);
  eq("a share past the ends is held on the lane", C.lanePlaces([-1, 2]), [0, 1]);
  eq("not a number: the start", C.lanePlaces([Number.NaN]), [0]);

  const start = C.lanePlaces([0, 0, 0]);
  ok("at the start, level boats sit together in the family's order", start[0] === 0 && start[0] < start[1] && start[1] < start[2]);
  ok("…close enough to be one group", start[2] - start[0] < 0.08);

  const home = C.lanePlaces([1, 1, 1]);
  ok("all finished: they moor in a row at the lighthouse", home[2] === 1 && home[0] < home[1] && home[1] < home[2]);
  ok("nobody is past the end", Math.max(...home) <= 1 && Math.min(...home) >= 0);

  const lead = C.lanePlaces([0.5, 0.51]);
  ok("a small lead can always be seen", lead[1] - lead[0] >= 0.04);
  const level = C.lanePlaces([0.5, 0.5]);
  ok("level boats are closer than boats that aren't", level[1] - level[0] < lead[1] - lead[0]);

  // Whatever the shares, a boat that's further along is never drawn behind one that isn't.
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let ordered = true;
  let inside = true;
  for (let run = 0; run < 400; run++) {
    const n = 1 + Math.floor(rand() * 8);
    const shares = Array.from({ length: n }, () => Math.round(rand() * 8) / 8);
    const at = C.lanePlaces(shares);
    for (let a = 0; a < n; a++) {
      if (at[a] < 0 || at[a] > 1) inside = false;
      for (let b = 0; b < n; b++) if (shares[a] > shares[b] && at[a] <= at[b]) ordered = false;
    }
  }
  ok("further along is never behind (400 made-up crews)", ordered);
  ok("every boat stays on the lane (400 made-up crews)", inside);
  eq("the same shares give the same places", C.lanePlaces([0.25, 0.75, 0.25]), C.lanePlaces([0.25, 0.75, 0.25]));

  eq("the tide: nothing gone at the start", C.tideGone(60, 60), 0);
  eq("the tide: half the time gone", C.tideGone(30, 60), 0.5);
  eq("the tide: all gone", C.tideGone(0, 60), 1);
  eq("the tide: never past the ends", [C.tideGone(90, 60), C.tideGone(-5, 60)], [0, 1]);
  eq("the tide: a window of no length is over", C.tideGone(0, 0), 1);
}

// ── 2. The crew's run of days ────────────────────────────────────────────────
{
  const today = "2026-12-15";
  const run = (count, lastDate) => ({ count, lastDate });
  eq("one kid is no crew", C.crewStreak({ a: run(5, today) }, ["a"], today), 0);
  eq("nobody has a run", C.crewStreak({}, ["a", "b"], today), 0);
  eq("one kid without a run: no crew run", C.crewStreak({ a: run(5, today) }, ["a", "b"], today), 0);
  eq("both finished today, three days each", C.crewStreak({ a: run(3, today), b: run(3, today) }, ["a", "b"], today), 3);
  eq("the shorter run is the crew's", C.crewStreak({ a: run(9, today), b: run(2, today) }, ["a", "b"], today), 2);
  // a: yesterday back 5 days · b: today back 3 days → they share yesterday and the day before.
  eq("one hasn't finished yet today: the days they share so far", C.crewStreak({ a: run(5, "2026-12-14"), b: run(3, today) }, ["a", "b"], today), 2);
  eq("both last finished yesterday: still alive", C.crewStreak({ a: run(4, "2026-12-14"), b: run(6, "2026-12-14") }, ["a", "b"], today), 4);
  eq("someone missed yesterday: over", C.crewStreak({ a: run(4, "2026-12-13"), b: run(6, today) }, ["a", "b"], today), 0);
  eq("runs that never overlap", C.crewStreak({ a: run(1, "2026-12-14"), b: run(1, today) }, ["a", "b"], today), 0);
  eq("across a month's end", C.crewStreak({ a: run(3, "2026-12-01"), b: run(5, "2026-12-01") }, ["a", "b"], "2026-12-02"), 3);
  eq("a date that isn't one", C.crewStreak({ a: run(3, "soon"), b: run(3, today) }, ["a", "b"], today), 0);
  eq("a clock set back: no run claimed from the future", C.crewStreak({ a: run(3, "2026-12-20"), b: run(3, "2026-12-20") }, ["a", "b"], today), 0);
}

// ── 3. What they're saving for ───────────────────────────────────────────────
{
  const item = (id, cost, o = {}) => ({ id, child_id: null, label: id, emoji: null, image_url: null, cost_points: cost, kind: "reward", sort_order: 0, enabled: true, ...o });
  eq("no rewards", C.savingFor([], "k", 5), null);
  eq("no list at all", C.savingFor(null, "k", 5), null);
  eq("the nearest one still out of reach", C.savingFor([item("far", 50), item("near", 12), item("have", 5)], "k", 10)?.label, "near");
  eq("…and how many more", C.savingFor([item("near", 12)], "k", 10)?.need, 2);
  eq("they can get everything: nothing to save for", C.savingFor([item("a", 5), item("b", 10)], "k", 10), null);
  eq("a goal comes before a nearer reward", C.savingFor([item("near", 12), item("bike", 100, { kind: "goal" })], "k", 10)?.label, "bike");
  eq("a goal they've reached steps aside", C.savingFor([item("near", 12), item("bike", 8, { kind: "goal" })], "k", 10)?.label, "near");
  eq("someone else's reward isn't theirs", C.savingFor([item("hers", 12, { child_id: "other" }), item("ours", 30)], "k", 10)?.label, "ours");
  eq("their own reward counts", C.savingFor([item("mine", 12, { child_id: "k" })], "k", 10)?.label, "mine");
  eq("a switched-off reward doesn't", C.savingFor([item("off", 12, { enabled: false })], "k", 10), null);
  eq("a free thing is nothing to save for", C.savingFor([item("free", 0)], "k", 0), null);
}

// ── 4. A kid's spot ──────────────────────────────────────────────────────────
{
  const TZ = "America/New_York";
  // The wall keeps its own time (the last sync plus what has passed since): here it is noon,
  // whenever this runs.
  const day = T.dayKeyInTz(Date.now(), TZ);
  const NOON = T.wallTimeToUtcMs(`${day}T12:00`, TZ);
  const nowMin = 12 * 60;
  const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  const AVA = "k-ava";
  const LEO = "k-leo";
  const kid = (id, name, n) => ({ id, name, avatar: null, photo_url: null, color: "#8b5cf6", birthday: "2018-03-02", settings: null, sort_order: n });
  const chore = (id, title, o = {}) => ({ id, child_id: null, title, icon: null, points: 1, days_of_week: null, rotation_member_ids: null, assignee_ids: [], assign_mode: "each", active: true, sort_order: 0, ...o });
  const step = (id, routine_id, n) => ({ id, routine_id, order_index: n, label: id, icon: null, photo_url: null, step_type: "task", reward_points: 1, start_time: null, duration_min: null });
  const routine = (id, childId, name, start, end, n) => ({ id, child_id: childId, person_id: null, name, type: "schedule", active: true, sort_order: n, start_time: start, end_time: end, days_of_week: null });
  const state = (over = {}, snap = {}) => {
    const now = new Date(NOON).toISOString();
    return {
      deviceSecret: "x",
      householdId: "h",
      kind: "wall",
      pinHash: null,
      lastSync: now,
      trustedAt: Date.now(),
      lastTrustedDay: day,
      points: { [AVA]: 10, [LEO]: 2 },
      progress: {},
      personProgress: {},
      streaks: {},
      outbox: [],
      snapshot: {
        household: { id: "h", name: "Home", plus_active: false, parent_pin_set: false, settings: { timezone: TZ } },
        children: [kid(AVA, "Ava", 0), kid(LEO, "Leo", 1)],
        people: [],
        routines: [],
        steps: [],
        chores: [
          chore("c-bed", "Make bed", { child_id: AVA, assignee_ids: [AVA, LEO], sort_order: 0 }),
          chore("c-cat", "Feed the cat", { child_id: AVA, assignee_ids: [AVA], sort_order: 1 }),
          chore("c-trash", "Take out the trash", { assign_mode: "anyone", sort_order: 2 }),
        ],
        chore_completions: [],
        store_items: [],
        groundings: [],
        corners: [],
        rewards: [],
        calm_tools: [],
        server_time: now,
        ...snap,
      },
      ...over,
    };
  };
  const titles = (d) => d.todos.map((t) => `${t.chore.title}${t.done ? " (done)" : ""}${t.anyone ? " (anyone)" : ""}${t.fresh ? " (fresh)" : ""}`);

  let d = C.spotDay(state(), state().snapshot.children[0]);
  eq("theirs first, then what anyone can take", titles(d), ["Make bed", "Feed the cat", "Take out the trash (anyone)"]);
  eq("three to do", d.left, 3);
  eq("the other kid sees only what's theirs", titles(C.spotDay(state(), state().snapshot.children[1])), ["Make bed", "Take out the trash (anyone)"]);

  // A check made a moment ago stays where it was (it can still be taken back).
  let s = state();
  d = C.spotDay(s, s.snapshot.children[0], new Set([C.markKey(AVA, "c-bed")]));
  eq("just ticked: done, and still in its place", titles(d), ["Make bed (done) (fresh)", "Feed the cat", "Take out the trash (anyone)"]);
  eq("…and one fewer to do", d.left, 2);

  // Saved: it goes to the end.
  s = state({ progress: { [AVA]: { date: day, completed: ["c-bed"] } } });
  eq("saved: what's done goes last", titles(C.spotDay(s, s.snapshot.children[0])), ["Feed the cat", "Take out the trash (anyone)", "Make bed (done)"]);

  // Leo is ticking the trash right now: it isn't Ava's to take any more. Once he's saved it, it's gone from hers.
  s = state();
  eq("someone else is taking it: off their spot", titles(C.spotDay(s, s.snapshot.children[0], new Set([C.markKey(LEO, "c-trash")]))), ["Make bed", "Feed the cat"]);
  eq("…and it's on his, done", titles(C.spotDay(s, s.snapshot.children[1], new Set([C.markKey(LEO, "c-trash")]))), ["Make bed", "Take out the trash (done) (anyone) (fresh)"]);
  s = state({ progress: { [LEO]: { date: day, completed: ["c-trash"] } } });
  eq("he took it: nothing left of it for her", titles(C.spotDay(s, s.snapshot.children[0])), ["Make bed", "Feed the cat"]);
  eq("he took it: it stays on his, done", titles(C.spotDay(s, s.snapshot.children[1])), ["Make bed", "Take out the trash (done) (anyone)"]);

  // Routines, around noon.
  {
    const past = { routines: [routine("r-am", AVA, "Morning", hhmm(nowMin - 110), hhmm(nowMin - 20), 0)], steps: [step("s1", "r-am", 0), step("s2", "r-am", 1), step("s3", "r-am", 2)] };
    s = state({ progress: { [AVA]: { date: day, completed: ["s1"] } } }, past);
    d = C.spotDay(s, s.snapshot.children[0]);
    eq("a routine whose time has passed can still be finished: it's on the spot", [d.routine?.name, d.routine?.left, d.routine?.total], ["Morning", 2, 3]);
    eq("…it isn't on the board", d.live, null);

    const later = { routines: [routine("r-pm", AVA, "Bedtime", hhmm(nowMin + 45), hhmm(nowMin + 120), 0)], steps: [step("b1", "r-pm", 0)] };
    s = state({}, later);
    d = C.spotDay(s, s.snapshot.children[0]);
    eq("a routine that hasn't opened isn't something to do yet", d.routine, null);
    eq("…it's what's next, with its time", [d.later?.name, d.later?.at], ["Bedtime", (await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/calendar.ts").href)).formatClock(hhmm(nowMin + 45))]);

    const open = { routines: [routine("r-now", AVA, "After school", hhmm(nowMin - 30), hhmm(nowMin + 40), 0)], steps: [step("n1", "r-now", 0), step("n2", "r-now", 1)] };
    s = state({}, open);
    d = C.spotDay(s, s.snapshot.children[0]);
    eq("a routine that's open is on the board: the spot points there", [d.live?.routine.name, d.routine], ["After school", null]);
    s = state({ progress: { [AVA]: { date: day, completed: ["n1", "n2"] } } }, open);
    eq("…until it's finished", C.spotDay(s, s.snapshot.children[0]).live, null);
  }

  // Grounded with rewards paused: nothing to save for on the spot.
  const store = [{ id: "r1", child_id: null, label: "Movie night", emoji: null, image_url: null, cost_points: 15, kind: "reward", sort_order: 0, enabled: true }];
  s = state({}, { store_items: store });
  eq("saving for the next reward", C.spotDay(s, s.snapshot.children[0]).saving?.need, 5);
  s = state({}, { store_items: store, groundings: [{ id: "g1", child_id: AVA, reason: null, note: null, started_on: day, ends_on: null, pause_rewards: true, pause_screen_time: true, pause_fun: true, privileges_lost: null, status: "active" }] });
  d = C.spotDay(s, s.snapshot.children[0]);
  eq("grounded", d.grounded, true);
  eq("rewards are paused: no saving line", d.saving, null);

  eq("the family's day together", C.crewTotals(state({ progress: { [AVA]: { date: day, completed: ["c-bed"] } } })), { done: 1, total: 3 });
}

if (fails) {
  console.log(`\n${fails} failed, ${passes} passed.`);
  process.exit(1);
}
console.log(`All good: ${passes} checks on Today's board (the lane, the crew's run, a kid's spot).`);
