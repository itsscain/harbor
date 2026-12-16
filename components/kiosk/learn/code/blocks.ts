import type { CSSProperties } from "react";
import type { Block, CodeLevel } from "@/lib/learn/types";
import { elseIndex, toPython } from "@/lib/learn/program";
import { onColor } from "@/lib/kiosk/colors";

// The block editor's model: what each block looks like (by age), and immutable edits on the
// program tree. A "list path" points at a block list: [] is the program itself, and each step
// is [blockIndex, "b" | "e"] into a block's body or else-branch.

export type ListPath = (number | "b" | "e")[];
export type Cursor = { list: ListPath; index: number };
export type Sel = { list: ListPath; index: number } | null;

export const PAIR_KIND = { b: "body", e: "else" } as const;

/** The list a path points at. */
export function listAt(prog: Block[], path: ListPath): Block[] {
  let cur = prog;
  for (let k = 0; k < path.length; k += 2) {
    const b = cur[path[k] as number];
    if (!b) return [];
    cur = (path[k + 1] === "e" ? b.else : b.body) ?? [];
  }
  return cur;
}

/** Return a copy of the program with the list at `path` replaced by fn(list). */
export function editList(prog: Block[], path: ListPath, fn: (l: Block[]) => Block[]): Block[] {
  if (!path.length) return fn(prog);
  const [i, br, ...rest] = path as [number, "b" | "e", ...ListPath];
  return prog.map((b, k) => {
    if (k !== i) return b;
    const key = br === "e" ? "else" : "body";
    return { ...b, [key]: editList(b[key] ?? [], rest, fn) };
  });
}

export const insertAt = (prog: Block[], c: Cursor, block: Block) => editList(prog, c.list, (l) => [...l.slice(0, c.index), block, ...l.slice(c.index)]);
export const removeAt = (prog: Block[], list: ListPath, index: number) => editList(prog, list, (l) => l.filter((_, k) => k !== index));
export const updateAt = (prog: Block[], list: ListPath, index: number, patch: Partial<Block>) => editList(prog, list, (l) => l.map((b, k) => (k === index ? { ...b, ...patch } : b)));
export const blockAt = (prog: Block[], list: ListPath, index: number): Block | undefined => listAt(prog, list)[index];

export const isContainer = (op: string) => op === "repeat" || op === "if" || op === "ifelse" || op === "until" || op === "def";
export const sameList = (a: ListPath, b: ListPath) => a.length === b.length && a.every((x, i) => x === b[i]);

/** A run step's address (from the engine: indices, else-branch as -1-i) → the editor's list+index.
 *  A step inside a function call lights up the call itself. */
export function stepTarget(prog: Block[], at: number[]): { list: ListPath; index: number } | null {
  let list: ListPath = [];
  let cur = prog;
  for (let k = 0; k < at.length; k++) {
    const raw = at[k];
    const isElse = raw < 0;
    const i = isElse ? -1 - raw : raw;
    const b = cur[i];
    if (!b) return null;
    if (k === at.length - 1 || b.op === "call") return { list, index: i };
    const next = at[k + 1];
    const intoElse = next < 0;
    list = [...list, i, intoElse ? "e" : "b"];
    cur = (intoElse ? b.else : b.body) ?? [];
  }
  return null;
}
export { elseIndex };
/** One block as a line of Python (a container: just its header line, e.g. "for i in range(3):"). */
export const pyLine = (b: Block) => toPython([{ ...b, body: [], else: [] }])[0]?.trim() ?? b.op;

// ── Looks ────────────────────────────────────────────────────────────────────────────────────
export type BlockLook = { icon: string; word: string; color: string; edge: string; text?: string };
// (Every hue is dark enough for its white word: 3:1 or better.)
const MOTION = { color: "#2f8fe0", edge: "#1f6db3" };
const TURN = { color: "#1a9c7d", edge: "#117a60" };
const DANCE = { color: "#8468f5", edge: "#6148cf" };
const PAINT = { color: "#e9604f", edge: "#c24636" };
const PEN = { color: "#64748b", edge: "#475569" };
/** The loop's orange: Repeat blocks, and every picture of one. */
export const LOOP = { color: "#d66617", edge: "#a84d0f" };
const IF = { color: "#9d55ec", edge: "#7536c2" };
const FUNC = { color: "#e2548b", edge: "#b83a6c" };
export const NOTE_COLOR: Record<string, [string, string]> = {
  C: ["#e5484d", "#b4262b"], D: ["#e8711f", "#b65212"], E: ["#c98a04", "#946403"], F: ["#1e9e54", "#14743c"], G: ["#3b82f6", "#1d4ed8"], A: ["#a052ee", "#7730c4"],
};
/** The ground a map is drawn on: open water (small wave marks) and Mars. */
export const SEA = "radial-gradient(circle at 50% 120%, rgba(255,255,255,0.12) 0 30%, transparent 31%) 0 0/34px 20px, linear-gradient(165deg, #3aa6dc, #1c74b4)";
export const MARS = "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.08) 0 2px, transparent 3px) 0 0/22px 22px, linear-gradient(165deg, #d9794c, #ac4d2a)";
/** A block's surface: its color lit from above, a soft shade along the lower edge. No ledge. */
export const blockFace = (color: string, edge: string): CSSProperties => ({
  background: `linear-gradient(180deg, color-mix(in srgb, #ffffff 13%, ${color}), ${color} 58%)`,
  boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.34), inset 0 -2px 0 ${edge}, 0 8px 14px -9px rgba(2, 8, 18, 0.75)`,
  color: onColor(color),
});
export const PIXEL_COLOR: Record<string, string> = { r: "#ef4444", b: "#3b82f6", g: "#22c55e", y: "#facc15", o: "#fb923c", p: "#a855f7", n: "#92400e", k: "#1f2937", w: "#ffffff" };
export const COLOR_NAME: Record<string, string> = { r: "red", b: "blue", g: "green", y: "yellow", o: "orange", p: "purple", n: "brown", k: "black", w: "white" };
export const MOVE_EMOJI: Record<string, string> = { wave: "👋", spin: "🌀", jump: "⬆️", clap: "👏", kick: "🦵", bow: "🙇" };
export const COND_LABEL: Record<string, { icon: string; word: string }> = {
  blocked: { icon: "⛔", word: "path blocked" },
  clear: { icon: "✅", word: "path clear" },
  blockedLeft: { icon: "⬅️⛔", word: "blocked on the left" },
  blockedRight: { icon: "⛔➡️", word: "blocked on the right" },
  atGoal: { icon: "🏁", word: "at the goal" },
  fish: { icon: "🐟", word: "on a fish" },
};

export function lookOf(op: string): BlockLook {
  switch (op) {
    case "up": return { icon: "⬆️", word: "Up", ...MOTION };
    case "down": return { icon: "⬇️", word: "Down", ...MOTION };
    case "left": return { icon: "⬅️", word: "Left", ...MOTION };
    case "right": return { icon: "➡️", word: "Right", ...MOTION };
    case "fwd": return { icon: "⬆️", word: "Forward", ...MOTION };
    case "tl": return { icon: "↩️", word: "Turn left", ...TURN };
    case "tr": return { icon: "↪️", word: "Turn right", ...TURN };
    case "paint": return { icon: "🖌️", word: "Paint", ...PAINT };
    case "penup": return { icon: "✏️", word: "Pen up", ...PEN };
    case "pendown": return { icon: "🖊️", word: "Pen down", ...PEN };
    case "catch": return { icon: "🎣", word: "Catch", color: "#0f9c8d", edge: "#0b786c" };
    case "wait": return { icon: "⏳", word: "Wait", color: "#718198", edge: "#556277" };
    case "repeat": return { icon: "🔁", word: "Repeat", ...LOOP };
    case "until": return { icon: "🔁", word: "Repeat until", ...LOOP };
    case "if": return { icon: "❓", word: "If", ...IF };
    case "ifelse": return { icon: "❓", word: "If", ...IF };
    case "def": return { icon: "🧩", word: "Define", ...FUNC };
    case "call": return { icon: "🧩", word: "Call", ...FUNC };
  }
  if (MOVE_EMOJI[op]) return { icon: MOVE_EMOJI[op], word: op[0].toUpperCase() + op.slice(1), ...DANCE };
  if (NOTE_COLOR[op]) return { icon: "🔔", word: op, color: NOTE_COLOR[op][0], edge: NOTE_COLOR[op][1], text: op };
  const fd = /^fd(\d)$/.exec(op);
  if (fd) return { icon: "⬆️", word: `Forward ${fd[1]}`, ...MOTION, text: fd[1] };
  const rt = /^(rt|lt)(\d+)$/.exec(op);
  if (rt) return { icon: rt[1] === "rt" ? "↪️" : "↩️", word: `${rt[1] === "rt" ? "Right" : "Left"} ${rt[2]}°`, ...TURN, text: `${rt[2]}°` };
  const col = /^color:(.)$/.exec(op);
  if (col) return { icon: "🎨", word: COLOR_NAME[col[1]] ?? col[1], color: PIXEL_COLOR[col[1]] ?? "#999", edge: "rgba(0,0,0,0.25)" };
  return { icon: "▪️", word: op, ...PEN };
}

/** The palette a level offers: its action blocks, then the containers it allows. */
export function paletteOf(level: CodeLevel, solution: Block[]): { op: string; make: () => Block }[] {
  const out: { op: string; make: () => Block }[] = level.palette.map((op) => ({ op, make: () => ({ op }) }));
  if (level.loops) out.push({ op: "repeat", make: () => ({ op: "repeat", n: 3, body: [] }) });
  if (level.untils) out.push({ op: "until", make: () => ({ op: "until", cond: "atGoal", body: [] }) });
  if (level.ifs) {
    // A plain "if" (no else) when that's what the answer uses — e.g. "if on a fish: catch".
    const plain = JSON.stringify(solution).includes('"op":"if"');
    const cond = condsOf(solution, "if")[0] ?? "blocked";
    out.push(plain ? { op: "if", make: () => ({ op: "if", cond, body: [] }) } : { op: "ifelse", make: () => ({ op: "ifelse", cond: "blocked", body: [], else: [] }) });
  }
  if (level.funcs) {
    const name = solution.find((b) => b.op === "def")?.name ?? "myBlock";
    out.push({ op: "def", make: () => ({ op: "def", name, body: [] }) });
  }
  return out;
}

/** The conditions a level's if/until blocks can ask (from its solution, plus sensible extras). */
export function condsOf(solution: Block[], kind: "if" | "until"): string[] {
  const found = new Set<string>();
  const walk = (p: Block[]) => p.forEach((b) => {
    if (b.cond && ((kind === "until") === (b.op === "until"))) found.add(b.cond);
    if (b.body) walk(b.body);
    if (b.else) walk(b.else);
  });
  walk(solution);
  // A level about fish asks about fish (wall sensors would just be noise there).
  if (kind === "if" && !found.has("fish")) ["blocked", "blockedRight", "blockedLeft"].forEach((c) => found.add(c));
  else if (kind === "until") found.add("atGoal");
  return [...found];
}

/** The next block the known answer would place, given what the child has so far (top level). */
export function nextHint(prog: Block[], solution: Block[]): { index: number; block: Block } | null {
  const sol = solution.filter((b) => b.op !== "def");
  const mine = prog.filter((b) => b.op !== "def");
  let i = 0;
  while (i < mine.length && i < sol.length && JSON.stringify(mine[i]) === JSON.stringify(sol[i])) i++;
  if (i >= sol.length) return null;
  return { index: i, block: sol[i] };
}
