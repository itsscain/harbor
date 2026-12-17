import type { Theme } from "./meta";

// An island's sea chart: where its levels sit, the lane a boat sails between them, and the land it
// sails around. Pure numbers (no React, nothing random), so an island looks the same every time a
// child opens it, and scripts/check-learn.mjs can prove that every island of every course fits
// every wall. Drawn by components/kiosk/learn/VoyageMap.tsx.

export type Pt = { x: number; y: number };
/** One stretch of the lane: a cubic curve. */
export type Seg = readonly [Pt, Pt, Pt, Pt];
/** A level's place. `dir` = which way a boat is heading as it gets there. */
export type Stop = Pt & { dir: 1 | -1 };
export type Chart = { w: number; h: number; /** Kept free at the top for the island's name. */ head: number; /** How wide a level is. */ size: number; rows: number; stops: Stop[]; /** The lane INTO each level (the first comes in from the edge of the chart). */ lane: Seg[] };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r1 = (n: number) => Math.round(n * 10) / 10;
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Levels never sit further apart than this: a big wall gets more sea around them, not longer trips. */
const MOST = 236;

/** …and on a wide wall two rows around one island is the shape to have, while there's this much
 *  between its levels. */
const ENOUGH = 138;

/** Rows of levels that go back and forth (a boat turns around at the end of each): four or fewer
 *  in one long swell, two rows around an island when the wall is wide, and otherwise as many rows
 *  as leaves the most room between two levels. */
export function chartFor(n: number, w: number, h: number, head: number): Chart {
  const side = clamp(w * 0.155, 70, 178);
  const top = head + 60;
  const foot = h - 110;
  const gapWith = (rows: number) => {
    const per = Math.ceil(n / rows);
    return Math.min(MOST, per > 1 ? (w - side * 2) / (per - 1) : MOST, rows > 1 ? ((foot - top) / (rows - 1)) * 1.12 : MOST);
  };
  let rows = 1;
  for (let r = 2; r <= Math.min(n, 8); r++) if (gapWith(r) > gapWith(rows) + 2) rows = r;
  if (w > h * 1.25) rows = n <= 4 && gapWith(1) >= ENOUGH ? 1 : gapWith(2) >= ENOUGH ? 2 : rows;
  const size = Math.round(clamp(gapWith(rows) * 0.48, 46, 100));

  const down = rows > 1 ? Math.min((foot - top) / (rows - 1), 372) : 0;
  const first = (top + foot) / 2 - (down * (rows - 1)) / 2;
  // One row is one long swell; several rows only ripple.
  const swell = rows === 1 ? Math.min(92, (foot - top) * 0.3) : Math.min(16, down * 0.06);
  const stops: Stop[] = [];
  const base = Math.floor(n / rows);
  for (let r = 0; r < rows; r++) {
    const count = base + (r < n % rows ? 1 : 0);
    const dir = r % 2 ? -1 : 1;
    for (let k = 0; k < count; k++) {
      const t = count > 1 ? k / (count - 1) : 0.5;
      const x = side + (dir > 0 ? t : 1 - t) * (w - side * 2);
      stops.push({ x: r1(x), y: r1(first + r * down + swell * (k % 2 ? -1 : 1)), dir });
    }
  }
  // The last level (the boss, the biggest) has its name under it: it always sits on the high side.
  if (rows > 1) stops[n - 1].y = r1(first + (rows - 1) * down - swell);
  const lane = stops.map((b, i): Seg => {
    if (!i) return [{ x: -44, y: r1(b.y + 34) }, { x: r1(b.x * 0.32), y: r1(b.y + 34) }, { x: r1(b.x * 0.5), y: b.y }, b];
    const a = stops[i - 1];
    if (a.dir === b.dir) return [a, { x: r1((a.x + b.x) / 2), y: a.y }, { x: r1((a.x + b.x) / 2), y: b.y }, b];
    const turn = a.dir * side * 0.94;
    return [a, { x: r1(a.x + turn), y: a.y }, { x: r1(b.x + turn), y: b.y }, b];
  });
  return { w, h, head, size, rows, stops, lane };
}

/** The boat: how big it is beside these levels, and how far short of a level it waits on the lane. */
export const boatFor = (size: number) => {
  const boat = Math.round(size * 1.12);
  return { boat, short: Math.round(size * 0.58 + boat * 0.43) };
};

/** The least height an island needs so its levels stay easy to tap (a short wall scrolls instead). */
export function leastHeight(n: number, w: number, head: number): number {
  let h = head + 250;
  while (h < 1600 && chartFor(n, w, h, head).size < Math.min(58, chartFor(n, w, 1600, head).size)) h += 20;
  return h;
}

const on = ([a, b, c, d]: Seg, t: number): Pt => {
  const u = 1 - t;
  const f = (k: "x" | "y") => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
  return { x: f("x"), y: f("y") };
};
/** Points along a stretch of the lane. */
export const along = (s: Seg, n = 24): Pt[] => Array.from({ length: n + 1 }, (_, i) => on(s, i / n));
export const lengthOf = (s: Seg) => along(s, 40).reduce((sum, p, i, all) => (i ? sum + dist(p, all[i - 1]) : 0), 0);
export const pathOf = (s: Seg) => `M${s[0].x} ${s[0].y}C${s[1].x} ${s[1].y} ${s[2].x} ${s[2].y} ${s[3].x} ${s[3].y}`;
/** Several stretches as one line (no gaps in the dots where they meet). */
export const laneOf = (segs: readonly Seg[]) => segs.map((s, i) => (i ? pathOf(s).replace(/^M[^C]*/, "") : pathOf(s))).join("");

/** Where the boat waits for each level, as the middle of the boat: that far short of the level along
 *  the lane itself (after a turn the lane comes in from the side, so that isn't straight beside it). */
export function berthsOf(c: Chart): Pt[] {
  const { boat, short } = boatFor(c.size);
  return c.lane.map((seg) => {
    const back = along(seg, 48).reverse();
    let left = short;
    let at = back[back.length - 1];
    for (let i = 1; i < back.length; i++) {
      const step = dist(back[i - 1], back[i]);
      if (step >= left) {
        const k = left / step;
        at = { x: back[i - 1].x + (back[i].x - back[i - 1].x) * k, y: back[i - 1].y + (back[i].y - back[i - 1].y) * k };
        break;
      }
      left -= step;
    }
    // (It floats by its waterline, 82% of the way down: VoyageMap's offset-anchor.)
    return { x: at.x, y: at.y - boat * 0.32 };
  });
}

// ── The land ─────────────────────────────────────────────────────────────────────────────────
export type Thing = Pt & { e: string; size: number; kind: "land" | "water" | "air" };
/** A piece of ground. Pieces of one island (`isle`) run into each other. */
export type Ground = Pt & { rx: number; ry: number; isle: number };
export type Scene = { things: Thing[]; ground: Ground[]; waves: Pt[] };

const hash = (s: string, k: number) => {
  let h = 2166136261 ^ k;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};
const STEP = 12;

/** What's on the island and in the water around it: the tallest thing where there's the most room,
 *  the rest beside it on the same ground, and a few things swimming or flying. Nothing ever sits on
 *  a level, its stars or the lane. */
export function sceneFor(c: Chart, theme: Theme, key: string): Scene {
  const solid: (Pt & { r: number })[] = [];
  for (const s of c.stops) {
    solid.push({ x: s.x, y: s.y, r: c.size * 0.66 });
    for (const dx of [-20, 0, 20]) solid.push({ x: s.x + dx, y: s.y + c.size * 0.5 + 17, r: 24 });
  }
  for (const s of c.lane) for (const p of along(s, 20)) solid.push({ ...p, r: 22 });
  const room = (x: number, y: number) => {
    let r = Math.min(x - 8, c.w - 8 - x, c.h - 10 - y, y - c.head + 6);
    for (const o of solid) if (r > 0) r = Math.min(r, Math.hypot(x - o.x, y - o.y) - o.r);
    return r;
  };
  // Where the boat will wait, one place per level: nothing swims or flies there, and the land keeps
  // clear of it on a wall with the room.
  const { boat } = boatFor(c.size);
  const berths = berthsOf(c);
  const cells: (Pt & { r: number; berth: number })[] = [];
  for (let y = c.head + STEP; y < c.h - STEP; y += STEP)
    for (let x = STEP; x < c.w; x += STEP) cells.push({ x, y, r: room(x, y), berth: Math.min(...berths.map((b) => Math.hypot(x - b.x, y - b.y))) - boat * 0.44 });

  const things: Thing[] = [];
  const foot = (t: Pt & { size: number }) => t.y + t.size * 0.42;
  const put = (e: string | undefined, kind: Thing["kind"], least: number, most: number, like: (p: Pt, size: number) => number): Thing | null => {
    if (!e) return null;
    let best: (Pt & { r: number }) | null = null;
    let score = -1000;
    for (const p of cells) {
      const r = Math.min(p.r - (kind === "land" ? 0 : 5), most);
      if (r < least || (kind !== "land" && p.berth < r * 0.86)) continue;
      const s = r + like(p, r * 1.94) - 0.16 * Math.max(0, r * 0.9 - p.berth);
      if (s > score) {
        score = s;
        best = { x: p.x, y: p.y, r };
      }
    }
    if (!best) return null;
    const t: Thing = { e, kind, x: best.x, y: best.y, size: Math.round(best.r * 1.94) };
    things.push(t);
    const { x, y, r } = best;
    for (const p of cells) p.r = Math.min(p.r, Math.hypot(p.x - x, p.y - y) - r * 0.94);
    return t;
  };
  const mid = { x: c.w / 2, y: (c.head + c.h) / 2 };
  // A bigger wall gets a bigger island, and each island leans its own way.
  const grand = clamp(Math.min(c.w / 1100, (c.h - c.head) / 450), 1, 1.3);
  const lean = hash(key, 7) > 0.5 ? 1 : -1;
  // The last places to put something: the corners outside a turn, and the strip under the last row
  // (its levels' names are there).
  const last = c.rows > 1 ? c.stops[c.stops.length - 1].y : c.h;
  const rim = (p: Pt) => (c.rows > 2 ? 0.7 : 0.34) * Math.max(0, 120 - Math.min(p.x, c.w - p.x)) + 0.4 * Math.max(0, p.y - last);
  // Where the rows are close together, smaller things still fit between them.
  const small = c.rows > 2 ? 21 : 26;
  // Beside another thing means on the same ground: its foot at the same height, or not at all.
  const beside = (h: Thing) => (p: Pt, size: number) => {
    const step = Math.abs(p.y + size * 0.42 - foot(h));
    return step > 24 ? -Infinity : -0.13 * Math.abs(p.x - h.x) - 0.5 * step - rim(p);
  };

  // Two rows sail around one long island; anything else leaves room for two smaller ones.
  const isles: Thing[][] = [];
  const hero = put(theme.tall[0], "land", small, 68 * grand, (p) => -0.07 * Math.abs(p.x - mid.x) - 0.04 * Math.abs(p.y - mid.y) - rim(p));
  if (hero) {
    const near = [put(c.rows === 2 ? theme.tall[1] : undefined, "land", 30, 56 * grand, beside(hero)), put(theme.low[0], "land", 21, 34 * grand, beside(hero)), put(c.rows === 2 ? theme.low[1] : undefined, "land", 21, 34 * grand, beside(hero))];
    isles.push([hero, ...near.filter((t) => t !== null)]);
    if (c.rows !== 2) {
      const second = put(theme.tall[1], "land", small, 60, (p) => Math.min(0.06 * dist(p, hero), 22) - rim(p));
      if (second) isles.push([second, ...[put(theme.low[1], "land", 21, 32, beside(second))].filter((t) => t !== null)]);
    }
  }
  // Swimming and flying things spread out.
  const away = (p: Pt, way: number) => Math.min(0.045 * Math.min(400, ...things.map((t) => dist(p, t))), 12) - rim(p) - 0.02 * Math.abs(p.y - mid.y) + (way * 6 * (p.x - mid.x)) / c.w;
  (theme.water ?? []).slice(0, 2).forEach((e, i) => put(e, "water", 24, 37, (p) => away(p, i ? -lean : lean)));
  (theme.air ?? []).slice(0, 2).forEach((e, i) => put(e, "air", 24, 34, (p) => away(p, i ? lean : -lean) - 0.03 * (p.y - c.head)));

  // The ground under them: a piece under each, and one between neighbors so they share an island.
  const ground: Ground[] = [];
  // (It may run behind a level, like a shore behind a buoy, but never under the lane.)
  const water = c.lane.flatMap((s) => along(s, 26));
  const keep = c.size * 0.18 + 12;
  const clear = (g: Pt & { rx: number; ry: number }) =>
    Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2).every((a) => {
      const p = { x: g.x + Math.cos(a) * g.rx, y: g.y + Math.sin(a) * g.ry };
      return p.x > 14 && p.x < c.w - 14 && p.y > c.head - 8 && p.y < c.h + 6 && water.every((q) => dist(p, q) > keep);
    });
  const lay = (g: Ground, least: number, bridge = false) => {
    // Too close to the lane: thinner first (a low beach), shorter only after that.
    let { y, rx, ry } = g;
    while (rx > least && !clear({ ...g, y, rx, ry })) {
      if (ry > 10) {
        ry -= 1.4;
        y -= 0.7;
      } else rx *= 0.94;
    }
    if (clear({ ...g, y, rx, ry }) || !bridge) ground.push({ ...g, y: r1(y), rx: r1(rx), ry: r1(ry) });
  };
  isles.forEach((list, isle) => {
    const row = [...list].sort((a, b) => a.x - b.x);
    row.forEach((t, i) => {
      lay({ x: t.x, y: r1(foot(t) - 3), rx: t.size * 0.5 + 34, ry: t.size * 0.13 + 13, isle }, t.size * 0.44);
      const next = row[i + 1];
      if (next && Math.abs(next.x - t.x) < 260 && Math.abs(foot(next) - foot(t)) < 44) lay({ x: r1((t.x + next.x) / 2), y: r1((foot(t) + foot(next)) / 2 - 2), rx: Math.abs(next.x - t.x) * 0.46, ry: 17, isle }, Math.abs(next.x - t.x) * 0.34, true);
    });
  });

  const waves: Pt[] = [];
  for (let k = 0; k < 60 && waves.length < 9; k++) {
    const p = { x: Math.round(30 + hash(key, k) * (c.w - 60)), y: Math.round(c.head + 8 + hash(key, k + 200) * (c.h - c.head - 30)) };
    if (room(p.x, p.y) < 18 || waves.some((q) => dist(p, q) < 120)) continue;
    if (things.some((t) => dist(p, t) < t.size * 0.62 + 18) || ground.some((g) => Math.hypot((p.x - g.x) / (g.rx + 46), (p.y - g.y) / (g.ry + 46)) < 1)) continue;
    waves.push(p);
  }
  return { things, ground, waves };
}

/** A piece of ground as a shape: rounder than a rock, never a plain oval. `grow` makes the shoals
 *  around it (the same shape, further out). */
export function groundPath(g: Ground, key: string, grow = 0, dy = 0): string {
  const N = 9;
  const pts = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const k = 1 + (hash(key, Math.round(g.x) + i * 31) - 0.5) * 0.15;
    return { x: g.x + Math.cos(a) * (g.rx * k + grow), y: g.y + dy + Math.sin(a) * (g.ry * k + grow * 0.56) };
  });
  const p = (i: number) => pts[(i + N) % N];
  let d = `M${r1(pts[0].x)} ${r1(pts[0].y)}`;
  for (let i = 0; i < N; i++) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += `C${r1(b.x + (c.x - a.x) / 6)} ${r1(b.y + (c.y - a.y) / 6)} ${r1(c.x - (e.x - b.x) / 6)} ${r1(c.y - (e.y - b.y) / 6)} ${r1(c.x)} ${r1(c.y)}`;
  }
  return `${d}Z`;
}

/** What's wrong with an island's chart on a wall of this size (nothing, if the check passes). */
export function chartProblems(n: number, w: number, h: number, head: number, theme: Theme, key: string): string[] {
  const c = chartFor(n, w, h, head);
  const out: string[] = [];
  if (c.stops.length !== n) out.push(`${c.stops.length} places for ${n} levels`);
  if (c.size < 46) out.push(`levels only ${c.size}px wide`);
  c.stops.forEach((s, i) => {
    // Under a level: its stars, its name or "Play" (a boss is a fifth bigger than the rest).
    const under = c.size * (i === n - 1 ? 0.6 : 0.56) + 28;
    if (s.x < c.size * 0.62 || s.x > w - c.size * 0.62 || s.y < head + c.size * 0.4 || s.y + under > h - 8) out.push(`level ${i + 1} doesn't fit (${Math.round(s.x)}, ${Math.round(s.y)})`);
    for (const t of c.stops.slice(i + 1)) if (dist(s, t) < c.size * 1.16) out.push(`two levels touch (${Math.round(dist(s, t))}px apart, ${c.size}px wide)`);
  });
  if (c.lane.some((s) => along(s).some((p, k) => k > 8 && (p.x < 8 || p.x > w - 8)))) out.push("the lane leaves the chart");
  const scene = sceneFor(c, theme, key);
  if (!scene.things.some((t) => t.kind === "land")) out.push("no land");
  for (const t of scene.things) for (const s of c.stops) if (dist(s, t) < c.size * 0.5 + t.size * 0.42) out.push(`${t.kind} thing on top of a level`);
  const { boat } = boatFor(c.size);
  berthsOf(c).forEach((b, i) => {
    for (const t of scene.things) if (t.kind !== "land" && dist(b, t) < boat * 0.4 + t.size * 0.4) out.push(`${t.e} is where the boat waits for level ${i + 1}`);
  });
  return out;
}
