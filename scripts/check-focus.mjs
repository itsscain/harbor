#!/usr/bin/env node
// Checks ADHD support's rules (lib/kiosk/focus.ts): who gets it, how long a step gets before the
// bell, what the wall does as the minutes pass, and the move breaks.
//   node scripts/check-focus.mjs

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const F = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/focus.ts").href);
const C = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/coach.ts").href);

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
const MIN = 60_000;

// ── 1. Who gets what ─────────────────────────────────────────────────────────
const kid = (settings) => ({ settings });
eq("off by default", F.focusOn(kid({})), false);
eq("no settings at all", F.focusOn(kid(null)), false);
eq("nobody", F.focusOn(null), false);
eq("on", F.focusOn(kid({ focus: true })), true);
eq("only `true` counts", F.focusOn(kid({ focus: "yes" })), false);
eq("timed with the support, by default", F.focusTimes(kid({ focus: true })), true);
eq("timer switched off", F.focusTimes(kid({ focus: true, focusClock: false })), false);
eq("timer alone does nothing", F.focusTimes(kid({ focusClock: true })), false);
eq("tells a grown-up by default", F.focusTells(kid({ focus: true })), true);
eq("telling switched off", F.focusTells(kid({ focus: true, focusTell: false })), false);
eq("no timer, nothing to tell", F.focusTells(kid({ focus: true, focusClock: false })), false);

// ── 2. How long a step gets ──────────────────────────────────────────────────
const step = (o = {}) => ({ label: "Brush my teeth", hint: null, duration_min: null, is_fun: false, kind: "standard", ...o });
eq("the fun at the end is never timed", F.stepAllowMin(step({ is_fun: true }), { closesIn: 30, left: 3 }), null);
eq("with a grown-up: they're already there", F.stepAllowMin(step({ kind: "together" }), { closesIn: 30, left: 3 }), null);
eq("its own minutes, and one of grace", F.stepAllowMin(step({ duration_min: 3 }), { closesIn: 30, left: 3 }), 4);
eq("minutes in its name", F.stepAllowMin(step({ label: "Read for 20 minutes" }), { closesIn: 5, left: 1 }), 21);
eq("minutes in its tip", F.stepAllowMin(step({ hint: "Two minutes, top and bottom" }), { closesIn: null, left: 4 }), 3);
eq("a fair share, capped at five", F.stepAllowMin(step(), { closesIn: 34, left: 3 }), 5);
eq("a fair share", F.stepAllowMin(step(), { closesIn: 12, left: 4 }), 3);
eq("never under two", F.stepAllowMin(step(), { closesIn: 3, left: 6 }), 2);
eq("no window: five", F.stepAllowMin(step(), { closesIn: null, left: 4 }), 5);
eq("the window just closed: still a real allowance", F.stepAllowMin(step(), { closesIn: 0, left: 2 }), 5);

// ── 3. A step's clock, minute by minute ──────────────────────────────────────
const T0 = 1_700_000_000_000;
const spec = { key: "d:k:s", childId: "k", stepId: "s", routineId: "r", allowMin: 4 };
let c = F.newClock(spec, T0);
eq("fresh: going", F.focusPhase(c, T0), "going");
eq("full ring", F.clockShare(c, T0), 1);
eq("half a ring", F.clockShare(c, T0 + 2 * MIN), 0.5);
eq("words: whole minutes, rounded up", F.clockWords(c, T0 + 10_000), "4 min");
eq("words near the end", F.clockWords(c, T0 + 4 * MIN - 20_000), "1 min");
eq("still going a second before", F.focusPhase(c, T0 + 4 * MIN - 1000), "going");
eq("time's up: ring", F.focusPhase(c, T0 + 4 * MIN), "ask");
eq("finished in time", F.howItWent(c, T0 + 3 * MIN), "ontime");
eq("ticked seconds after it began: just the plain cheer", F.howItWent(c, T0 + 5000), null);
eq("no clock, nothing to say about it", F.howItWent(null, T0), null);

// Nobody answers: three bells, three minutes apart, then a grown-up is told once, then quiet.
let now = T0;
let bells = 0;
let tells = 0;
const bellAt = [];
for (; now <= T0 + 60 * MIN; now += 5000) {
  const p = F.focusPhase(c, now);
  if (p === "ask") {
    c = F.afterAsk(c, now);
    bells++;
    bellAt.push(Math.round((now - T0) / MIN));
  } else if (p === "tell") {
    c = F.afterTold(c);
    tells++;
  }
}
eq("three bells in an hour of silence", bells, F.FOCUS_ASKS);
eq("at the end of its time, then every three minutes", bellAt, [4, 7, 10]);
eq("a grown-up is told once", tells, 1);
eq("then it's quiet", F.focusPhase(c, T0 + 90 * MIN), "quiet");
eq("an empty ring while a bell waits", F.clockShare(F.afterAsk(F.newClock(spec, T0), T0 + 4 * MIN), T0 + 5 * MIN), 0);
eq("finished after the bell: they came back", F.howItWent(c, T0 + 12 * MIN), "back");
eq("minutes on the step", F.minutesOn(c, T0 + 13 * MIN), 13);

// They answer "Still going" every time: more time each time, and still only three bells.
c = F.newClock(spec, T0);
bells = 0;
tells = 0;
for (now = T0; now <= T0 + 60 * MIN; now += 5000) {
  const p = F.focusPhase(c, now);
  if (p === "ask") {
    c = F.afterAsk(c, now);
    bells++;
    eq(`bell ${bells} waits for an answer`, F.focusPhase(c, now + 1000), "waiting");
    c = F.afterAnswer(c, now + 20_000);
    eq(`answer ${bells}: going again`, F.focusPhase(c, now + 21_000), "going");
    ok(`answer ${bells}: a fresh stretch of time`, F.clockShare(c, now + 21_000) > 0.95);
  } else if (p === "tell") {
    c = F.afterTold(c);
    tells++;
  }
}
eq("still three bells when every one is answered", bells, 3);
eq("and still told once, after the third stretch runs out", tells, 1);
eq("answering nothing changes nothing", F.afterAnswer(F.newClock(spec, T0), T0 + MIN).dueAt, T0 + 4 * MIN);

eq("more time: half the step's own, at least two minutes", F.extendMs(F.newClock({ ...spec, allowMin: 2 }, T0)), 2 * MIN);
eq("more time: half of five", F.extendMs(F.newClock({ ...spec, allowMin: 5 }, T0)), 2.5 * MIN);
eq("more time: never more than five minutes", F.extendMs(F.newClock({ ...spec, allowMin: 21 }, T0)), 5 * MIN);

// ── 4. Move breaks ───────────────────────────────────────────────────────────
ok("there are quick ones and slow ones", F.MOVES.some((m) => m.calm) && F.MOVES.some((m) => !m.calm));
let last = null;
const seen = new Set();
for (let i = 0; i < 40; i++) {
  const m = F.pickMove(last, false, i);
  ok(`never the same move twice (${i})`, m.id !== last);
  seen.add(m.id);
  last = m.id;
}
eq("every move gets its turn", seen.size, F.MOVES.length);
last = null;
for (let i = 0; i < 20; i++) {
  const m = F.pickMove(last, true, i);
  ok(`evening: only slow ones (${i})`, m.calm && m.id !== last);
  last = m.id;
}
for (const m of F.MOVES) {
  ok(`"${m.name}" is said in the recorded voice`, C.COACH_LINES.includes(m.say));
  ok(`"${m.name}" is short (under half a minute)`, m.reps * m.beat <= 30);
}
for (const l of [C.FOCUS_PLAN, C.FOCUS_STILL, C.FOCUS_MOVED, ...C.FOCUS_ONTIME, ...C.FOCUS_BACK]) ok(`"${l}" is in the voice library list`, C.COACH_LINES.includes(l));
// The praise is for coming back. The drifting is never named.
for (const l of [...C.FOCUS_BACK, ...C.FOCUS_ONTIME]) ok(`"${l}" never scolds`, !/late|slow|finally|forgot|distract|again\?|hurry/i.test(l));

console.log(fails ? `\n${fails} failed, ${passes} passed` : `All good: ${passes} checks on ADHD support's rules.`);
process.exit(fails ? 1 : 0);
