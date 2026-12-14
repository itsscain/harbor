// The phone's guides (lib/help.ts) and "What's new" (lib/whats-new.ts) point at real things.
//   node scripts/check-help.mjs
// Checks, without running the app:
//   • every guide id is unique, has steps, and belongs to a group that's shown;
//   • every "go" button and every What's-new link lands on a page that exists;
//   • every guide named from What's new, the setup card or the wall exists;
//   • every *button name* a guide prints in bold is a label somewhere in the app (so a renamed
//     button can't leave a guide pointing at nothing). Names from outside Harbor (the iPad's own
//     Settings) are listed below.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const problems = [];

// Labels that aren't Harbor's: the tablet's own settings.
const OUTSIDE = new Set(["Add to Home Screen", "Display & Brightness", "Auto-Lock", "Never", "Guided Access", "Accessibility"]);

const help = read("lib/help.ts");
const body = help.slice(help.indexOf("export const HELP_TOPICS"), help.indexOf("const words ="));
const groupKeys = [...help.slice(help.indexOf("export const HELP_GROUPS"), help.indexOf("export const HELP_TOPICS")).matchAll(/key: "([a-z]+)"/g)].map((m) => m[1]);
const topics = body.split(/\n  \{\n/).slice(1).map((chunk) => ({
  id: chunk.match(/id: "([^"]+)"/)?.[1] ?? "?",
  group: chunk.match(/group: "([^"]+)"/)?.[1] ?? "?",
  steps: [...(chunk.match(/steps: \[([\s\S]*?)\n    \],/)?.[1] ?? "").matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]),
  note: chunk.match(/note: "((?:[^"\\]|\\.)*)"/)?.[1] ?? "",
  href: chunk.match(/go: \{ href: "([^"]+)"/)?.[1] ?? null,
}));

const ids = new Set();
for (const t of topics) {
  if (ids.has(t.id)) problems.push(`guide id used twice: ${t.id}`);
  ids.add(t.id);
  if (t.steps.length === 0) problems.push(`guide "${t.id}" has no steps`);
  if (t.steps.length > 4) problems.push(`guide "${t.id}" has ${t.steps.length} steps (four at most)`);
  if (!groupKeys.includes(t.group)) problems.push(`guide "${t.id}" is in a group that isn't shown: ${t.group}`);
}

// ── Links land on pages that exist ───────────────────────────────────────────
function pageExists(href) {
  const path = href.split(/[?#]/)[0];
  if (path === "/app") return existsSync(join(ROOT, "app/app/(parent)/page.tsx"));
  if (!path.startsWith("/app/")) return false;
  return existsSync(join(ROOT, "app/app/(parent)", path.slice("/app/".length), "page.tsx"));
}
for (const t of topics) if (t.href && !pageExists(t.href)) problems.push(`guide "${t.id}" goes to ${t.href}, which isn't a page`);

const news = read("lib/whats-new.ts");
for (const m of news.matchAll(/guide: "([^"]+)"/g)) if (!ids.has(m[1])) problems.push(`What's new names a guide that doesn't exist: ${m[1]}`);
for (const m of news.matchAll(/href: "([^"]+)"/g)) if (!pageExists(m[1])) problems.push(`What's new links to ${m[1]}, which isn't a page`);
const today = read("lib/today.ts");
for (const m of today.matchAll(/guide: (?:noKids \? )?"([^"]+)"(?: : "([^"]+)")?/g)) for (const g of [m[1], m[2]].filter(Boolean)) if (!ids.has(g)) problems.push(`the setup card names a guide that doesn't exist: ${g}`);

// (A page's own "How it works" link, or any link straight into a guide.)
for (const dir of ["app/app", "components/app"]) {
  for (const p of walk(join(ROOT, dir))) {
    const text = readFileSync(p, "utf8");
    for (const m of text.matchAll(/<GuideLink guide="([^"]+)"|\/app\/help\?open=([a-z-]+)/g)) {
      const g = m[1] ?? m[2];
      if (g && !ids.has(g)) problems.push(`${p.slice(ROOT.length + 1)} links to a guide that doesn't exist: ${g}`);
    }
  }
}

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) {
      if (!/node_modules|\.next|learn-voice|voice$/.test(p)) walk(p, out);
    } else if (/\.(tsx|ts)$/.test(f) && !p.endsWith(join("lib", "help.ts")) && !p.endsWith(join("lib", "whats-new.ts"))) out.push(p);
  }
  return out;
}
const source = ["components/app", "components/ui", "components/kiosk", "app/app", "lib"].flatMap((d) => walk(join(ROOT, d))).map((p) => readFileSync(p, "utf8")).join("\n");
// (JSX writes an apostrophe as &apos; and an ampersand as &amp;.)
const has = (label) => [label, label.replace(/'/g, "&apos;"), label.replace(/&/g, "&amp;"), label.replace(/'/g, "’")].some((v) => source.includes(v));
const seen = new Set();
for (const t of topics) {
  for (const text of [...t.steps, t.note]) {
    const parts = text.replace(/\\"/g, '"').split("*");
    if (parts.length % 2 === 0) problems.push(`guide "${t.id}" has an unclosed *bold* mark: ${text.slice(0, 60)}`);
    for (let i = 1; i < parts.length; i += 2) {
      const label = parts[i];
      if (seen.has(label) || OUTSIDE.has(label)) continue;
      seen.add(label);
      if (!has(label)) problems.push(`guide "${t.id}" names a button the app doesn't have: "${label}"`);
    }
  }
}

if (problems.length) {
  console.log(`Guides: ${problems.length} problem${problems.length === 1 ? "" : "s"}\n  ` + problems.join("\n  "));
  process.exit(1);
}
console.log(`All good: ${topics.length} guides, ${seen.size} button names found in the app, every link lands on a page.`);
