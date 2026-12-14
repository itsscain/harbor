#!/usr/bin/env node
// When may a wall load a newer release into itself? (lib/kiosk/updateRule.ts)
//   node scripts/check-update.mjs
// Never while someone is using it, never in a loop, and never in dev.

import { createJiti } from "jiti";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const U = await jiti.import(pathToFileURL(ROOT + "/lib/kiosk/updateRule.ts").href);

let fails = 0;
let passes = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passes++;
  else {
    fails++;
    console.log(`FAIL ${name}\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`);
  }
};
const now = 1_800_000_000_000;
const min = 60_000;
const q = (over = {}) => U.shouldUpdate({ live: "bbb", mine: "aaa", resting: true, busy: false, idle: 5 * min, tried: null, now, ...over });

eq("a newer build, resting, nobody near: load it", q(), true);
eq("the same build: nothing to do", q({ live: "aaa" }), false);
eq("not known yet (offline, or the first minute): wait", q({ live: null }), false);
eq("never in dev, either side", [q({ mine: "dev" }), q({ live: "dev" })], [false, false]);
eq("a routine open, a calm-down, a lesson or a timer running: wait", q({ busy: true }), false);
eq("resting but just touched: wait a minute", [q({ idle: 20_000 }), q({ idle: 61_000 })], [false, true]);
eq("a wall that never rests: only after half an hour untouched", [q({ resting: false, idle: 10 * min }), q({ resting: false, idle: 29 * min }), q({ resting: false, idle: 31 * min })], [false, false, true]);
eq("a reload that didn't take is not tried again for six hours", [q({ tried: { build: "bbb", at: now - 10 * min } }), q({ tried: { build: "bbb", at: now - 5 * 3_600_000 } }), q({ tried: { build: "bbb", at: now - 7 * 3_600_000 } })], [false, false, true]);
eq("…but a NEWER release than the one it tried is loaded right away", q({ live: "ccc", tried: { build: "bbb", at: now - 10 * min } }), true);
eq("busy beats everything", q({ busy: true, resting: true, idle: 3 * 3_600_000 }), false);

console.log(fails ? `\n${fails} failed, ${passes} passed.` : `All good — ${passes} checks passed.`);
process.exit(fails ? 1 : 0);
