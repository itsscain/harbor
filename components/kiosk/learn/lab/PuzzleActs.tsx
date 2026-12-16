"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { applyMachine, bitValues, gate, shiftLetter, toBits } from "@/lib/learn/codelab";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { Chunk, YesNo, useShuffled } from "../kit";
import type { ActProps } from "../acts/common";
import { ChoiceTile, PromptRow, tileState, useChoice, useLater, usePrompt } from "../acts/common";
import { Glyph, GlyphRow, WithGlyphs } from "../art/Glyph";

// The Code Lab's quick puzzles — each one a real computer-science idea you can hold in your hand:
// binary lights, the halving trick for searching, sorting by swapping neighbors, secret codes,
// logic gates, function machines and coordinates.

const hashSeed = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

// ── Binary Beacons ───────────────────────────────────────────────────────────────────────────
export function BinaryAct({ act, fx, onDone }: ActProps<"binary">) {
  const vals = bitValues(act.bits);
  const make = act.mode === "make";
  usePrompt(fx, [make ? SAY.binaryMake : SAY.binaryRead], fx.voice === "keys" ? -1 : 420);
  const [on, setOn] = useState<number[]>(() => (make ? vals.map(() => 0) : toBits(act.target, act.bits)));
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState(false);
  const later = useLater();
  const total = vals.reduce((s, v, i) => s + (on[i] ? v : 0), 0);
  const opts = useShuffled(act.options ?? [], fx.seed);
  const c = useChoice(String(act.target), fx, onDone, { why: `The lights that are on add up: ${vals.filter((_, i) => on[i]).join(" + ")} = ${act.target}.` });
  const flip = (i: number) => {
    if (!make || done) return;
    sfx("tick");
    setOn(on.map((b, k) => (k === i ? 1 - b : b)));
  };
  // Flipping lights until something happens isn't the idea: set them, add them up, then check.
  const check = (el: HTMLElement) => {
    if (done) return;
    if (total === act.target) {
      setDone(true);
      fx.right(el);
      later(() => onDone(misses), 1600);
    } else {
      setMisses((m) => m + 1);
      fx.wrong(el);
    }
  };
  return (
    <div className="flex w-full max-w-[1000px] flex-col items-center gap-6">
      <PromptRow parts={[make ? SAY.binaryMake : SAY.binaryRead]}>{make ? <>Make <b className="rounded-xl bg-[var(--l-gold)]/30 px-3 text-[var(--l-ink)]">{act.target}</b> with the lights</> : "What number do the lights show?"}</PromptRow>
      <div className="l-panel flex flex-wrap justify-center gap-6 !rounded-[34px] px-10 py-7" data-flat>
        {vals.map((v, i) => (
          <button key={v} type="button" disabled={!make || done} onClick={() => flip(i)} className={cn("flex flex-col items-center gap-2 rounded-3xl px-3 py-3 transition-colors", make && !done && "hover:bg-white/5 active:bg-white/10")} aria-label={`light worth ${v}, ${on[i] ? "on" : "off"}`}>
            <Glyph e="💡" size={115} className={cn("transition-all duration-200", on[i] ? "drop-shadow-[0_0_34px_rgba(250,204,21,0.95)]" : "opacity-25 grayscale")} />
            <span className={cn("font-mono text-4xl font-bold", on[i] ? "text-[var(--l-gold)]" : "text-[#7f91ab]")}>{on[i]}</span>
            <span className="rounded-full bg-[rgba(214,228,245,0.12)] px-4 py-1 font-display text-[22px] font-bold tabular-nums text-[var(--l-ink)]">{v}</span>
          </button>
        ))}
      </div>
      {make ? (
        <div className="flex items-center gap-4">
          <span key={total} className={cn("l-pop-in rounded-full px-6 py-2 font-display text-3xl font-extrabold", done ? "bg-[var(--l-green)]/25 text-[var(--l-green-ink)]" : "bg-white text-[var(--l-ink)]")}>
            {vals.filter((_, i) => on[i]).join(" + ") || "0"} {on.some(Boolean) && `= ${total}`}
          </span>
          <Chunk tone="green" disabled={done} onClick={(e) => check(e.currentTarget)} className="flex h-16 items-center gap-2 rounded-full px-9 font-display text-[22px] font-extrabold">
            <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> Check
          </Chunk>
        </div>
      ) : (
        <div className="flex gap-4">
          {opts.map((n) => (
            <ChoiceTile key={n} state={tileState(String(n), c, String(act.target))} shakeKey={c.shake?.id === String(n) ? c.shake.n : undefined} onPick={(el) => c.choose(String(n), el)} className="h-24 w-28 font-display text-5xl font-extrabold">
              {n}
            </ChoiceTile>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Number Hunt (binary search) ──────────────────────────────────────────────────────────────
export function SearchAct({ act, fx, onDone }: ActProps<"search">) {
  usePrompt(fx, [SAY.searchIntro], fx.voice === "keys" ? -1 : 420);
  const secret = useMemo(() => (hashSeed(fx.seed) % act.max) + 1, [fx.seed, act.max]);
  const [lo, setLo] = useState(1);
  const [hi, setHi] = useState(act.max);
  const [guesses, setGuesses] = useState<{ n: number; dir: "up" | "down" | "hit" }[]>([]);
  const [found, setFound] = useState(false);
  const later = useLater();
  const mid = Math.floor((lo + hi) / 2);
  const guess = (n: number, el: HTMLElement) => {
    if (found || n < lo || n > hi) return;
    const g = [...guesses];
    if (n === secret) {
      g.push({ n, dir: "hit" });
      setGuesses(g);
      setFound(true);
      fx.right(el, [SAY.searchFound]);
      const extra = Math.max(0, g.length - act.limit);
      later(() => {
        if (act.coach || g.length > act.limit) void say(SAY.searchTip);
      }, 1600);
      later(() => onDone(extra), 3600);
      return;
    }
    const up = n < secret;
    g.push({ n, dir: up ? "up" : "down" });
    setGuesses(g);
    sfx("beep");
    void say(up ? SAY.higher : SAY.lower);
    if (up) setLo(n + 1);
    else setHi(n - 1);
  };
  const cols = act.max <= 20 ? 10 : act.max <= 50 ? 10 : 10;
  const last = guesses[guesses.length - 1];
  return (
    <div className="flex w-full max-w-[1000px] flex-col items-center gap-4">
      <PromptRow parts={[SAY.searchIntro]}>I&apos;m thinking of a number from 1 to {act.max}. Find it</PromptRow>
      <div className="flex items-center gap-3 font-display text-[19px] font-bold text-[var(--l-ink)]">
        <span className="rounded-full bg-[rgba(214,228,245,0.1)] px-4 py-2 tabular-nums">
          Guess {guesses.length} <span className="text-[var(--l-ink-2)]">of {act.limit}</span>
        </span>
        {last && !found && <span key={guesses.length} className="l-pop-in inline-flex items-center gap-1.5 rounded-full bg-[var(--l-gold)] px-4 py-2 text-[#4a3200]">{last.dir === "up" ? <ArrowUp className="h-5 w-5" strokeWidth={3} aria-hidden /> : <ArrowDown className="h-5 w-5" strokeWidth={3} aria-hidden />} {last.dir === "up" ? "Higher" : "Lower"} than {last.n}</span>}
        {found && <span className="l-pop-in rounded-full bg-[var(--l-green)]/25 px-4 py-1.5 text-[var(--l-green-ink)]"><Glyph e="🎯" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> {secret}. Found in {guesses.length}</span>}
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: act.max }, (_, i) => i + 1).map((n) => {
          const out = n < lo || n > hi;
          const hit = found && n === secret;
          return (
            <button key={n} type="button" disabled={found || out} onClick={(e) => guess(n, e.currentTarget)} className={cn("flex h-14 w-14 items-center justify-center rounded-[16px] font-display text-xl font-extrabold transition-all duration-300", out ? "scale-90 bg-[rgba(214,228,245,0.06)] text-[rgba(214,228,245,0.34)]" : "l-chunk l-paper", hit && "l-boing bg-[var(--l-green)] text-white", act.coach && !found && !out && n === mid && "l-hint ring-4 ring-[var(--l-gold)]")}>
              {hit ? <Glyph e="🎯" size="1.3em" /> : n}
            </button>
          );
        })}
      </div>
      {act.coach && !found && <span className="rounded-full bg-[var(--l-gold)]/25 px-4 py-1.5 font-display text-lg font-extrabold text-[var(--l-gold-ink)]"><Glyph e="💡" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> Try the glowing middle: it cuts the choices in half</span>}
    </div>
  );
}

// ── Swap Sort (bubble sort) ──────────────────────────────────────────────────────────────────
const inversions = (a: number[]) => a.reduce((n, x, i) => n + a.slice(i + 1).filter((y) => y < x).length, 0);
export function SwapSortAct({ act, fx, onDone }: ActProps<"swapsort">) {
  usePrompt(fx, [SAY.swapIntro], fx.voice === "keys" ? -1 : 420);
  const [arr, setArr] = useState(act.values);
  const [swaps, setSwaps] = useState(0);
  const [flash, setFlash] = useState<{ i: number; good: boolean; k: number } | null>(null);
  const [done, setDone] = useState(false);
  const later = useLater();
  const min = useMemo(() => inversions(act.values), [act.values]);
  const max = Math.max(...act.values);
  const swap = (i: number, el: HTMLElement) => {
    if (done) return;
    const good = arr[i] > arr[i + 1];
    const next = [...arr];
    [next[i], next[i + 1]] = [next[i + 1], next[i]];
    setArr(next);
    const n = swaps + 1;
    setSwaps(n);
    setFlash({ i, good, k: n });
    sfx(good ? "whoosh" : "soft-fail");
    if (next.every((v, k) => k === 0 || next[k - 1] <= v)) {
      setDone(true);
      fx.right(el, [SAY.swapDone]);
      later(() => onDone(n <= min ? 0 : n <= min + 4 ? 1 : 2), 2000);
    }
  };
  return (
    <div className="flex w-full max-w-[1100px] flex-col items-center gap-5">
      <PromptRow parts={[SAY.swapIntro]}>Swap neighbors to put them in order, smallest first</PromptRow>
      <div className="flex items-end gap-1">
        {arr.map((v, i) => (
          <div key={`${v}-${i}`} className="flex items-end">
            <div className="flex flex-col items-center gap-1">
              <span className={cn("flex w-[76px] items-start justify-center rounded-[20px] pt-2.5 font-display text-3xl font-extrabold transition-all duration-300", done ? "bg-[var(--l-green)] text-[#04301f]" : "text-white")} style={{ height: 54 + (v / max) * 180, background: done ? undefined : `linear-gradient(180deg, hsl(${206 + (v / max) * 60} 68% 58%), hsl(${206 + (v / max) * 60} 62% 42%))`, boxShadow: "inset 0 1px 0 rgba(255,255,255,0.35), 0 14px 24px -14px rgba(0,0,0,0.8)" }}>
                {v}
              </span>
              {act.emoji && <GlyphRow s={act.emoji ?? ""} size={32} />}
            </div>
            {i < arr.length - 1 && (
              <button type="button" disabled={done} onClick={(e) => swap(i, e.currentTarget)} className={cn("l-chunk l-paper mx-1 mb-10 flex h-12 w-12 items-center justify-center !rounded-full", flash?.i === i && (flash.good ? "ring-[3px] ring-[var(--l-green)]" : "l-shake ring-[3px] ring-[var(--l-coral)]"))} aria-label={`swap ${v} and ${arr[i + 1]}`}>
                <ArrowLeftRight className="h-6 w-6" strokeWidth={2.8} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 font-display text-xl font-extrabold">
        <span className="rounded-full bg-[rgba(214,228,245,0.1)] px-4 py-1.5 tabular-nums text-[var(--l-ink)]">{swaps} {swaps === 1 ? "swap" : "swaps"}</span>
        {flash && !flash.good && !done && <span key={flash.k} className="l-pop-in rounded-full bg-[var(--l-coral)]/25 px-4 py-1.5 text-[var(--l-coral-ink)]"><Glyph e="👀" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> Those two were already in order</span>}
        {done && <span className="l-pop-in rounded-full bg-[var(--l-green)]/25 px-4 py-1.5 text-[var(--l-green-ink)]">Sorted. The fewest possible is {min}</span>}
      </div>
      <span className="text-center font-display text-[17px] font-medium text-[var(--l-ink-2)]">This is a bubble sort: compare two neighbors. If the left one is bigger, swap them.</span>
    </div>
  );
}

// ── Secret Codes ─────────────────────────────────────────────────────────────────────────────
export function CipherAct({ act, fx, onDone }: ActProps<"cipher">) {
  usePrompt(fx, [SAY.cipherIntro], fx.voice === "keys" ? -1 : 420);
  const symbols = act.mode === "symbol" ? [...act.coded] : act.coded.split("");
  const decode = (ch: string) => (act.mode === "shift" ? shiftLetter(ch, -(act.shift ?? 1)) : act.key?.find(([s]) => s === ch)?.[1] ?? "?");
  const [open, setOpen] = useState<number[]>([]);
  const opts = useShuffled(act.options, fx.seed);
  const c = useChoice(act.answer, fx, onDone, { why: `Decode each letter with the key: it spells ${act.answer}.` });
  const units = act.mode === "symbol" ? segment(act.coded) : symbols;
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  return (
    <div className="flex w-full max-w-[1100px] flex-col items-center gap-5">
      <PromptRow parts={[SAY.cipherIntro]}>Crack the code. Tap each letter to decode it.</PromptRow>
      {/* The key */}
      <div className="l-panel max-w-full overflow-x-auto !rounded-[26px] px-4 py-3.5" data-flat>
        <span className="mb-2 flex items-center justify-center gap-2 font-display text-[17px] font-bold text-[var(--l-ink-2)]"><Glyph e="🔑" size={22} /> The key{act.mode === "shift" ? `: every letter moved ${act.shift} forward` : ""}</span>
        {act.mode === "shift" ? (
          <div className="flex gap-1">
            {letters.map((l) => (
              <div key={l} className="flex flex-col items-center">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--l-violet)]/20 font-mono text-lg font-bold text-[var(--l-violet-ink)]">{shiftLetter(l, act.shift ?? 1)}</span>
                <ChevronDown className="h-4 w-4 text-[var(--l-ink-3)]" strokeWidth={2.6} aria-hidden />
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--l-card-2)] font-mono text-lg font-bold text-[var(--l-ink)]">{l}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {(act.key ?? []).map(([s, l]) => (
              <span key={s} className="flex items-center gap-1 rounded-xl bg-[var(--l-card-2)] px-2.5 py-1 font-mono text-xl font-bold text-[var(--l-ink)]">
                <WithGlyphs text={s} size={34} /> = {l}
              </span>
            ))}
          </div>
        )}
      </div>
      {/* The message */}
      <div className="flex flex-wrap justify-center gap-2">
        {units.map((u, i) => {
          const isOpen = open.includes(i);
          return (
            <button key={i} type="button" disabled={isOpen} onClick={() => (sfx("pick"), setOpen((o) => [...o, i]))} className={cn("flex h-20 w-[72px] flex-col items-center justify-center rounded-2xl font-mono text-3xl font-bold transition-all", isOpen ? "l-pop-in bg-[var(--l-green)] text-[#04301f]" : "l-chunk l-paper ring-[3px] ring-inset ring-[#c4b5fd]")}>
              {isOpen ? decode(u) : <WithGlyphs text={u} size={42} />}
              {isOpen && <span className="font-mono text-sm opacity-80"><WithGlyphs text={u} size={18} /></span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {opts.map((w) => (
          <ChoiceTile key={w} state={tileState(w, c, act.answer)} shakeKey={c.shake?.id === w ? c.shake.n : undefined} onPick={(el) => c.choose(w, el)} className="h-20 min-w-[150px] px-5 font-mono text-3xl font-bold">
            {w}
          </ChoiceTile>
        ))}
      </div>
    </div>
  );
}
/** Split an emoji string into its symbols (emoji can be more than one UTF-16 unit). */
function segment(s: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (t: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) return [...new Seg(undefined, { granularity: "grapheme" }).segment(s)].map((x) => x.segment);
  return [...s];
}

// ── Logic Lab ────────────────────────────────────────────────────────────────────────────────
export function LogicAct({ act, fx, onDone }: ActProps<"logic">) {
  const light = act.mode === "light";
  usePrompt(fx, light ? [act.story, "~", SAY.logicLight] : [act.story, "~", SAY.logicPredict], fx.voice === "keys" ? -1 : 420);
  const one = act.gate === "NOT";
  // "Light it" starts dark: NOT starts with its switch ON.
  const [a, setA] = useState(light ? one : !!act.a);
  const [b, setB] = useState(light ? false : !!act.b);
  const [ways, setWays] = useState<string[]>([]);
  const [shown, setShown] = useState(!light ? false : true);
  const later = useLater();
  const out = gate(act.gate, a, b);
  const allWays = (one ? [[false, false], [true, false]] : [[false, false], [false, true], [true, false], [true, true]]).filter(([x, y]) => gate(act.gate, !!x, !!y)).length;
  const c = useChoice(gate(act.gate, !!act.a, !!act.b) ? "yes" : "no", fx, onDone, { why: act.gate === "AND" ? "AND needs both switches on." : act.gate === "OR" ? "OR needs at least one switch on." : "NOT flips it: on becomes off, and off becomes on." });
  const toggle = (which: "a" | "b") => {
    if (!light || ways.length >= allWays) return;
    sfx("tick");
    const na = which === "a" ? !a : a;
    const nb = which === "b" ? !b : b;
    if (which === "a") setA(na);
    else setB(nb);
    const key = `${na ? 1 : 0}${one ? "" : nb ? 1 : 0}`;
    if (gate(act.gate, na, nb) && !ways.includes(key)) {
      const w = [...ways, key];
      setWays(w);
      sfx("star");
      if (w.length >= allWays) {
        fx.right(null);
        later(() => onDone(0), 2000);
      }
    }
  };
  return (
    <div className="flex w-full max-w-[1000px] flex-col items-center gap-5">
      <PromptRow parts={[act.story]}>{act.story}</PromptRow>
      <div className="l-panel flex flex-wrap items-center justify-center gap-5 !rounded-[32px] px-8 py-7" data-flat>
        <div className="flex flex-col gap-3">
          {[["A", act.labels?.[0], a, () => toggle("a")] as const, ...(one ? [] : [["B", act.labels?.[1], b, () => toggle("b")] as const])].map(([name, label, v, fn]) => (
            <button key={name} type="button" disabled={!light} onClick={fn} aria-pressed={v} className="l-switchbox min-h-[72px] min-w-[190px] flex-col px-4 py-2">
              <span className="text-[17px] font-medium leading-tight"><WithGlyphs text={label || name} /></span>
              <span className="text-[22px] leading-tight">{v ? "On" : "Off"}</span>
            </button>
          ))}
        </div>
        <Glyph e="➡️" size={48} />
        <span className="l-machinebox h-24 w-32 text-3xl font-extrabold">{act.gate}</span>
        <Glyph e="➡️" size={48} />
        <Glyph e="💡" size={112} className={cn("transition-all duration-300", shown && out ? "drop-shadow-[0_0_30px_rgba(250,204,21,0.95)]" : "opacity-25 grayscale")} />
      </div>
      {light ? (
        <span className="flex min-h-[52px] flex-wrap items-center justify-center gap-2.5 font-display text-[20px] font-bold text-[var(--l-ink)]">
          Find every way to light it: {ways.length} of {allWays}
          {ways.map((w) => (
            <span key={w} className="l-pop-in inline-flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--l-gold)_22%,transparent)] px-4 py-2 text-[18px] leading-none text-[var(--l-gold-ink)]">
              {w.split("").map((d, i) => (
                <span key={i}>
                  {i ? "B" : "A"} <YesNo yes={d === "1"} />
                </span>
              ))}
            </span>
          ))}
        </span>
      ) : (
        <div className="flex gap-4">
          {["yes", "no"].map((id) => (
            <ChoiceTile key={id} state={tileState(id, c, gate(act.gate, !!act.a, !!act.b) ? "yes" : "no")} shakeKey={c.shake?.id === id ? c.shake.n : undefined} onPick={(el) => (c.choose(id, el), setShown(true))} className="h-20 w-44 font-display text-3xl font-extrabold">
              <WithGlyphs text={id === "yes" ? "💡 Yes, on" : "⚫ No, off"} />
            </ChoiceTile>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Function Machines ────────────────────────────────────────────────────────────────────────
export function MachineAct({ act, fx, onDone }: ActProps<"machine">) {
  const out = act.mode === "output";
  usePrompt(fx, [out ? SAY.machineOut : SAY.machineRule], fx.voice === "keys" ? -1 : 420);
  const opts = useShuffled(act.options, fx.seed);
  const c = useChoice(act.answer, fx, onDone, { why: out ? `${act.input} goes in, the rule changes it, and ${act.answer} comes out.` : `Check it: every input follows the rule ${act.answer}.` });
  return (
    <div className="flex w-full max-w-[1000px] flex-col items-center gap-5">
      <PromptRow parts={[out ? SAY.machineOut : SAY.machineRule]}>{out ? "What number will come out?" : "What rule is the machine using?"}</PromptRow>
      <div className="flex flex-wrap items-center justify-center gap-6">
        <div className="l-paper min-w-[190px] rounded-[24px] p-4">
          <div className="l-kicker grid grid-cols-2 gap-x-6 px-2 pb-1">
            <span>in</span>
            <span>out</span>
          </div>
          {act.examples.map(([i, o]) => (
            <div key={i} className="grid grid-cols-2 gap-x-6 rounded-lg px-2 py-0.5 font-mono text-2xl font-bold text-[var(--l-ink)] odd:bg-[var(--l-card-2)]">
              <span>{i}</span>
              <span>{o}</span>
            </div>
          ))}
          {out && (
            <div className="grid grid-cols-2 gap-x-6 rounded-lg bg-[var(--l-gold)]/25 px-2 py-0.5 font-mono text-2xl font-bold text-[var(--l-gold-ink)]">
              <span>{act.input}</span>
              <span>{c.found ? applyMachine(act.steps, act.input ?? 0) : "?"}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span key={c.found ?? "in"} className={cn("flex h-16 w-16 items-center justify-center rounded-full bg-[var(--l-blue)] font-display text-3xl font-extrabold text-[#06223d]", c.found && "l-pop-in")}>{out ? act.input : "?"}</span>
          <div className="l-machinebox h-32 w-40">
            <Glyph e="⚙️" size={48} className={cn("", c.found && "l-spin")} />
            <span className="text-2xl font-extrabold">{c.found ? (out ? <Check className="h-7 w-7" strokeWidth={3} aria-hidden /> : act.answer) : out ? "Rule" : "?"}</span>
          </div>
          <span className={cn("flex h-16 w-16 items-center justify-center rounded-full font-display text-3xl font-extrabold", c.found ? "l-pop-in bg-[var(--l-green)] text-[#04301f]" : "bg-[rgba(214,228,245,0.14)] text-[var(--l-ink-2)]")}>{out ? (c.found ? act.answer : "?") : "?"}</span>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {opts.map((o) => (
          <ChoiceTile key={o} state={tileState(o, c, act.answer)} shakeKey={c.shake?.id === o ? c.shake.n : undefined} onPick={(el) => c.choose(o, el)} className="h-20 min-w-[130px] px-4 font-mono text-3xl font-bold">
            {o}
          </ChoiceTile>
        ))}
      </div>
    </div>
  );
}

// ── Treasure Map (coordinates) ───────────────────────────────────────────────────────────────
export function PlotAct({ act, fx, onDone }: ActProps<"plot">) {
  const place = act.mode === "place";
  usePrompt(fx, [place ? SAY.plotPlace : SAY.plotRead], fx.voice === "keys" ? -1 : 420);
  const [tx, ty] = act.target;
  const answer = `(${tx}, ${ty})`;
  const opts = useShuffled(act.options ?? [], fx.seed);
  const c = useChoice(answer, fx, onDone, { why: `Across ${tx}, then up ${ty}: that's ${answer}.` });
  const [tappedAt, setTappedAt] = useState<string | null>(null);
  const C = Math.floor(Math.min(560 / (act.cols + 1), 380 / (act.rows + 1), 72));
  return (
    <div className="flex w-full max-w-[1000px] flex-col items-center gap-4">
      <PromptRow parts={[place ? SAY.plotPlace : SAY.plotRead]}>{place ? <>Put the <GlyphRow s={act.emoji} size="1.3em" className="mx-1 align-[-0.3em]" /> at <b className="rounded-xl bg-[var(--l-gold)]/30 px-2 font-mono text-[var(--l-ink)]">{answer}</b></> : <>Where is the <GlyphRow s={act.emoji} size="1.3em" className="mx-1 align-[-0.3em]" />?</>}</PromptRow>
      <div className="l-light l-parchment relative p-3" style={{ width: (act.cols + 1) * C + 24, height: act.rows * C + 64 }}>
        <Glyph e="🧭" size={48} className="pointer-events-none absolute -right-4 -top-5" />
        {Array.from({ length: act.rows }, (_, r) =>
          Array.from({ length: act.cols }, (_, x) => {
            const y = act.rows - 1 - r;
            const k = `(${x}, ${y})`;
            const isTarget = x === tx && y === ty;
            return (
              <button
                key={k}
                type="button"
                disabled={!place || !!c.found}
                onClick={(e) => {
                  setTappedAt(k);
                  c.choose(k, e.currentTarget);
                }}
                className={cn("absolute flex items-center justify-center rounded-md border border-[#b8965a]/70 font-mono text-sm text-transparent", place && !c.found && "hover:bg-white/50", tappedAt === k && k !== answer && "bg-[var(--l-coral)]/25 text-[var(--l-coral-ink)]")}
                style={{ left: 12 + C * 0.9 + x * C, top: 12 + r * C, width: C, height: C }}
                aria-label={k}
              >
                {tappedAt === k && k !== answer && k}
                {((!place && isTarget) || (place && c.found && isTarget)) && <GlyphRow s={act.emoji ?? ""} size={48} className={cn("absolute", c.found && "l-boing")} />}
              </button>
            );
          }),
        )}
        {Array.from({ length: act.cols }, (_, x) => (
          <span key={`x${x}`} className="absolute text-center font-display text-lg font-extrabold text-[var(--l-ink-2)]" style={{ left: 12 + C * 0.9 + x * C, top: 12 + act.rows * C + 4, width: C }}>
            {x}
          </span>
        ))}
        {Array.from({ length: act.rows }, (_, r) => (
          <span key={`y${r}`} className="absolute text-right font-display text-lg font-extrabold text-[var(--l-ink-2)]" style={{ left: 4, top: 12 + (act.rows - 1 - r) * C + C / 2 - 12, width: C * 0.7 }}>
            {r}
          </span>
        ))}
        <span className="absolute flex items-center gap-1 font-display text-[16px] font-bold text-[var(--l-ink-2)]" style={{ left: 16, top: 12 + act.rows * C + 6 }}>x <ArrowRight className="h-4 w-4" strokeWidth={2.8} aria-hidden /></span>
        <span className="absolute flex items-center gap-1 font-display text-[16px] font-bold text-[var(--l-ink-2)]" style={{ left: 14, top: 8 }}><ArrowUp className="h-4 w-4" strokeWidth={2.8} aria-hidden /> y</span>
      </div>
      {!place && (
        <div className="flex flex-wrap justify-center gap-3">
          {opts.map((o) => (
            <ChoiceTile key={o} state={tileState(o, c, answer)} shakeKey={c.shake?.id === o ? c.shake.n : undefined} onPick={(el) => c.choose(o, el)} className="h-20 min-w-[140px] px-4 font-mono text-3xl font-bold">
              {o}
            </ChoiceTile>
          ))}
        </div>
      )}
    </div>
  );
}
