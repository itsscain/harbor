#!/usr/bin/env node
// Harbor never shows the emoji font (DESIGN.md → Pictures). This checks the two ways it could
// creep back in:
//   node scripts/check-pictures.mjs
// 1. KEYS — every picture key the app uses (a step's "🪥", a preset's "🌮") has a Harbor drawing
//    (or a stand-in), so nothing can fall back to an emoji or to the blank mark.
// 2. WORDS — no emoji is typed into the interface itself: JSX text, a toast, a notification, a
//    label. In source, an emoji may only appear as a whole string of its own (a key, like "🍎"),
//    never beside words.
// (Harbor Learn has its own, stricter check: scripts/check-learn.mjs + learn-art.mjs missing.)

import { createJiti } from "jiti";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..").split("\\").join("/");
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT + "/" } });
const A = await jiti.import(pathToFileURL(ROOT + "/components/kiosk/learn/art/index.ts").href);

// Learn draws all of its own pictures and is checked separately; the dev mocks are made-up data.
const SKIP = /node_modules|\.next|\/lib\/learn\/|components\/kiosk\/learn\/|\/scripts\/|\/public\/|\/supabase\/|\/\.git\/|\/app\/dev\//;
// Ordinary type, not pictures.
const PLAIN = /[©®™★☆✓✔✕✖▶◀↔↗↘‼]/gu;
const EMOJI = /\p{Extended_Pictographic}/u;
// A string that is nothing but picture keys: "🍎", '🛏️', `🧑‍🤝‍🧑`.
const KEY = /(["'`])(?:[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F3FB}-\u{1F3FF}])+\1/gu;

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = `${dir}/${name}`;
    if (SKIP.test(p + "/")) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(name)) files.push(p);
  }
})(ROOT);

const missing = new Map();
const words = [];
for (const file of files) {
  const rel = relative(ROOT, file).split("\\").join("/");
  let block = false;
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((raw, i) => {
      // Comments may say anything.
      let line = raw;
      if (block) {
        const end = line.indexOf("*/");
        if (end < 0) return;
        line = line.slice(end + 2);
        block = false;
      }
      line = line.replace(/\/\*.*?\*\//g, "").replace(/\{\/\*.*?\*\/\}/g, "");
      const open = line.indexOf("/*");
      if (open >= 0) {
        block = true;
        line = line.slice(0, open);
      }
      line = line.replace(/(^|[^:"'`])\/\/.*$/, "$1").replace(PLAIN, "");
      if (!EMOJI.test(line)) return;
      for (const g of A.emojisIn(line)) {
        if (!A.hasPic(g)) {
          if (!missing.has(g)) missing.set(g, new Set());
          missing.get(g).add(rel);
        }
      }
      if (EMOJI.test(line.replace(KEY, '""'))) words.push(`${rel}:${i + 1}  ${raw.trim().slice(0, 110)}`);
    });
}

// Hearts are never anyone's face (components/ui/Pic.tsx) and aren't drawn on purpose.
for (const k of [...missing.keys()]) if (/^(?:\u2764|[\u{1F499}-\u{1F49C}])/u.test(k)) missing.delete(k);

let bad = 0;
if (missing.size) {
  bad += missing.size;
  console.log(`\n${missing.size} picture key(s) with no Harbor drawing — draw them (components/kiosk/learn/art/STYLE.md) or add a stand-in (art/index.ts):`);
  for (const [k, where] of missing) console.log(`  ${k}  ${[...where].slice(0, 3).join(", ")}`);
}
if (words.length) {
  bad += words.length;
  console.log(`\n${words.length} place(s) where an emoji is written into the interface — use <Pic e="…"/> for a family's picture, a lucide icon for Harbor's own, and plain words in text:`);
  for (const w of words) console.log("  " + w);
}
console.log(bad ? `\n${bad} problem(s).` : `All good — ${files.length} files: every picture key is drawn (${A.picCount()} drawings), and no emoji is written into the interface.`);
process.exit(bad ? 1 : 0);
