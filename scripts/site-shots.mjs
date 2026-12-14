// The public site's product pictures (public/site/*.webp): REAL screens, captured from the dev
// preview pages with their made-up family, at a chosen time of day.
//
//   1. npm run dev            (the pictures come from /dev/wall and /dev/today, which only exist in dev)
//   2. node scripts/site-shots.mjs [name,name…]
//
// It drives a headless Chromium over the DevTools protocol (no extra dependency): Edge or Chrome,
// found in the usual places, or set BROWSER=/path/to/chrome. Re-run it when a pictured screen
// changes shape, look at the results, and commit them. Keep each picture under ~100 KB.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "site");
const HOST = process.env.SITE_SHOTS_HOST ?? "http://localhost:3000";
const PORT = 9347;
const only = process.argv[2] ? process.argv[2].split(",") : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Today's date at a wall-clock time (the page's own Date is shifted to it before any script runs).
const at = (hh, mm) => {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d.getTime();
};
const shim = (t) =>
  `(() => { const off = ${t} - Date.now(); const R = Date; class D extends R { constructor(...a) { if (a.length === 0) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } } window.Date = D; })();`;
const click = (text) =>
  `(() => { const el = [...document.querySelectorAll('button,[role=tab]')].filter((e) => e.offsetParent !== null).find((e) => (e.innerText || '').trim() === ${JSON.stringify(text)}); if (el) el.click(); return !!el; })()`;
// Hide the card that holds some text (the preview's own chrome, a new account's checklist…).
const hideCard = (re) =>
  `(() => { const e = [...document.querySelectorAll('p,h2,span,b,strong')].find((x) => ${re}.test((x.innerText || '').trim()) && x.children.length < 3); let c = e; for (let i = 0; c && i < 7; i++) { c = c.parentElement; if (c && /rounded-(2xl|3xl|\\[)/.test(c.className || '') && c.getBoundingClientRect().height > 60) break; } if (c) c.style.display = 'none'; })()`;

/** name · viewport · time of day · page · (after it loads) · output width */
const SHOTS = [
  ["wall-today", { w: 1180, h: 820 }, at(15, 12), "/dev/wall?view=today&theme=day", async (p) => p.eval(click("Schedule")), 1800],
  ["wall-now", { w: 1180, h: 820 }, at(7, 24), "/dev/wall?view=today&theme=day&now=1", null, 1600],
  ["wall-kid", { w: 1180, h: 820 }, at(7, 24), "/dev/wall?view=child&now=1", null, 1600],
  ["wall-chores", { w: 1180, h: 820 }, at(16, 5), "/dev/wall?view=chores&theme=day", null, 1600],
  ["wall-meals", { w: 1180, h: 820 }, at(16, 5), "/dev/wall?view=meals&theme=day", null, 1600],
  ["wall-calendar", { w: 1180, h: 820 }, at(10, 20), "/dev/wall?view=calendar&theme=day", null, 1600],
  ["wall-rest", { w: 1180, h: 820 }, at(20, 30), "/dev/wall?view=saver&at=20:30", null, 1600],
  ["wall-grandparent", { w: 1180, h: 820 }, at(11, 40), "/dev/wall?view=today&theme=day&solo=1&easy=1", null, 1600],
  [
    "phone-today",
    { w: 390, h: 844, mobile: true, dark: true },
    at(15, 12),
    "/dev/today",
    async (p) => {
      // The preview page's own bar and theme button aren't part of the app.
      await p.eval(`(() => { for (const b of document.querySelectorAll('button')) if ((b.innerText || '').trim() === 'dark') b.style.display = 'none'; const back = [...document.querySelectorAll('a,button')].find((e) => (e.innerText || '').trim() === 'Back'); const bar = back && back.closest('header, div'); if (bar) bar.style.display = 'none'; })()`);
      await p.eval(hideCard("/^Getting started/i")); // a brand-new account's checklist
      await p.eval(hideCard("/Melatonin/")); // Harbor is an organizer: no medicine in the site's pictures
    },
    660,
  ],
];

function browserPath() {
  const list = [
    process.env.BROWSER,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  const found = list.find((p) => existsSync(p));
  if (!found) throw new Error("No Chrome or Edge found. Set BROWSER=/path/to/chrome.");
  return found;
}

async function open({ w, h, mobile = false, dark = false }) {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
  let id = 0;
  const pending = new Map();
  const waiters = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      const { r, j } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) j(new Error(d.error.message));
      else r(d.result);
    } else for (const fn of [...waiters]) fn(d);
  };
  const send = (method, params = {}) =>
    new Promise((r, j) => {
      const n = ++id;
      pending.set(n, { r, j });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  // (Next's dev overlay is not part of the picture.)
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `document.addEventListener("DOMContentLoaded",()=>{const s=document.createElement("style");s.textContent="nextjs-portal{display:none!important}";document.head.appendChild(s)})` });
  return {
    send,
    async goto(url, wait) {
      const loaded = new Promise((r) => {
        const fn = (d) => {
          if (d.method === "Page.loadEventFired") {
            waiters.splice(waiters.indexOf(fn), 1);
            r();
          }
        };
        waiters.push(fn);
      });
      await send("Page.navigate", { url });
      await Promise.race([loaded, sleep(45_000)]);
      await sleep(wait);
    },
    async eval(js) {
      const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true, userGesture: true });
      return r.result?.value;
    },
    async png() {
      return Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64");
    },
    close: () => ws.close(),
  };
}

const proc = spawn(browserPath(), ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "harbor-shots-"))}`, "--no-first-run", "--hide-scrollbars", "--mute-audio", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
try {
  for (let i = 0; i < 80; i++) {
    try {
      await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
      break;
    } catch {
      await sleep(250);
    }
  }
  mkdirSync(OUT, { recursive: true });
  for (const [name, size, time, path, after, width] of SHOTS) {
    if (only && !only.includes(name)) continue;
    const p = await open(size);
    await p.send("Page.addScriptToEvaluateOnNewDocument", { source: shim(time) });
    // (The first load of a dev page can come up before its styles do: load it twice.)
    await p.goto(HOST + path, 2500);
    await p.goto(HOST + path, 7500);
    if (after) {
      await after(p);
      await sleep(1200);
    }
    const info = await sharp(await p.png()).resize({ width }).webp({ quality: 82, effort: 6 }).toFile(join(OUT, `${name}.webp`));
    console.log(`${name.padEnd(18)} ${info.width}x${info.height}  ${Math.round(info.size / 1024)} KB`);
    p.close();
  }
} finally {
  proc.kill();
}
