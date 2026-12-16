"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ConceptId } from "@/lib/learn/types";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import type { ActProps } from "../acts/common";
import { FrameStage } from "../acts/common";
import { BlockIcon, BlockPill, LoopBlock } from "../code/Editor";
import { blockFace, lookOf } from "../code/blocks";
import { To, YesNo } from "../kit";
import { Glyph } from "../art/Glyph";

// Code Lab concept cards: a big coding idea, shown — not told. Each idea is a few frames; every
// frame has one sentence (spoken for kids who can't read yet) and a little animated demo of
// exactly that sentence: a robot following cards one at a time, a bug found and fixed, six claps
// squeezing into one loop, an if choosing an umbrella, a variable box filling with coins, a frog
// that jumps when YOU tap it. Watching the idea happen is what makes the blocks make sense.

export function ConceptAct({ act, fx, onDone }: ActProps<"concept">) {
  const [frame, setFrame] = useState(0);
  const [seen, setSeen] = useState(-1);
  const last = act.lines.length - 1;
  const voiced = fx.voice !== "keys";
  useEffect(() => {
    fx.setPrompt([act.lines[frame]]);
    // (Next only asks to be pressed once the picture has had time to show the idea.)
    const ready = window.setTimeout(() => setSeen(frame), 5200);
    const t = voiced ? window.setTimeout(() => void say(act.lines[frame]), frame === 0 ? 450 : 250) : 0;
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(ready);
    };
    // Each frame speaks its own sentence once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);
  const next = () => {
    sfx("tap");
    if (frame < last) setFrame(frame + 1);
    else {
      sfx("star");
      onDone(0);
    }
  };
  return (
    <FrameStage e="💡" title={act.title} text={act.lines[frame]} at={frame} of={last + 1} pulse={seen === frame} onNext={next}>
      <Demo concept={act.concept} frame={frame} />
    </FrameStage>
  );
}

function Demo({ concept, frame }: { concept: ConceptId; frame: number }): ReactNode {
  switch (concept) {
    case "program": return <ProgramDemo frame={frame} />;
    case "bug": return <BugDemo frame={frame} />;
    case "loop": return <LoopDemo frame={frame} />;
    case "condition": return <IfDemo frame={frame} />;
    case "until": return <UntilDemo frame={frame} />;
    case "function": return <FunctionDemo frame={frame} />;
    case "variable": return <VariableDemo frame={frame} />;
    case "event": return <EventDemo frame={frame} />;
    case "algorithm": return <AlgorithmDemo frame={frame} />;
    case "binary": return <BinaryDemo frame={frame} />;
    case "sorting": return <SortingDemo frame={frame} />;
    case "search": return <SearchDemo frame={frame} />;
    case "coordinates": return <CoordsDemo frame={frame} />;
    case "machine": return <MachineDemo frame={frame} />;
    case "logic": return <LogicDemo frame={frame} />;
    case "cipher": return <CipherDemo frame={frame} />;
    case "nested": return <NestedDemo frame={frame} />;
    case "data": return <DataDemo frame={frame} />;
    case "python": return <PythonDemo frame={frame} />;
  }
}

/** The timers of one frame's picture. Every effect that plans them returns `stop`, so a quick Next (or
 *  leaving) drops what the frame before still had coming, and two pictures never play at once. */
function useRunTimers() {
  const timers = useRef<number[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
  const stop = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);
  return { later, stop };
}

// ── A tiny robot world: a row of cells and a strip of instruction cards ─────────────────────
type Card = "R" | "L" | "clap" | "wave" | "spin" | "jump";
const CARD_OP: Record<Card, string> = { R: "right", L: "left", clap: "clap", wave: "wave", spin: "spin", jump: "jump" };

/** Runs `cards` one at a time (when `go` changes), moving the robot along a path of `cells`. */
function useRun(cards: Card[], go: number, start = 0, cells = 5) {
  const [i, setI] = useState(-1);
  const [pos, setPos] = useState(start);
  const [fell, setFell] = useState(false);
  const { later, stop } = useRunTimers();
  useEffect(() => {
    if (go <= 0) return;
    later(() => (setI(-1), setPos(start), setFell(false)), 0);
    let p = start;
    cards.forEach((c, k) => {
      later(() => {
        setI(k);
        if (c === "R") p = p + 1;
        else if (c === "L") p = p - 1;
        if (p < 0 || p >= cells) {
          setFell(true);
          sfx("bump");
        } else sfx(c === "R" || c === "L" ? "move" : "whoosh");
        setPos(Math.max(-0.6, Math.min(cells - 0.4, p)));
      }, 700 + k * 650);
    });
    later(() => setI(cards.length), 700 + cards.length * 650);
    return stop;
    // The run restarts whenever `go` changes (a new frame).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);
  return { i, pos, fell, done: i >= cards.length };
}

function Path({ cells = 5, pos, goal, fell, mood, actor = "🤖", goalEmoji = "🍪", move }: { cells?: number; pos: number; goal?: number; fell?: boolean; mood?: string; actor?: string; goalEmoji?: string; move?: string | null }) {
  const W = 92;
  return (
    <div className="relative" style={{ width: cells * W, height: W + 26 }}>
      {Array.from({ length: cells }, (_, x) => (
        <span key={x} className="absolute rounded-2xl bg-[#e4ebf2] shadow-[inset_0_0_0_1.5px_rgba(19,35,58,0.07)]" style={{ left: x * W + 4, top: 22, width: W - 8, height: W - 8 }} />
      ))}
      {goal !== undefined && (
        <span className={cn("absolute flex items-center justify-center", pos === goal && !fell && "l-boing")} style={{ left: goal * W, top: 22, width: W, height: W - 8 }}>
          <Glyph e={goalEmoji} size={64} />
        </span>
      )}
      <span className="absolute flex items-center justify-center" style={{ left: 0, top: 18, width: W, height: W, transform: `translate(${pos * W}px, ${fell ? 40 : 0}px) rotate(${fell ? 40 : 0}deg)`, transition: "transform 420ms cubic-bezier(0.34,1.3,0.64,1)", opacity: fell ? 0.5 : 1 }}>
        <Glyph key={move ?? ""} e={actor} size={76} className={cn(move && "l-hop")} />
      </span>
      {mood && <Glyph e={mood} size={48} className="l-pop-in absolute -top-3" style={{ left: pos * W + W * 0.62 }} />}
    </div>
  );
}

function Cards({ cards, at, bad, fixed }: { cards: Card[]; at: number; bad?: number; fixed?: number }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {cards.map((c, k) => (
        <span key={`${k}-${c}`} className={cn("rounded-[18px] transition-transform duration-300", k === at && "scale-110 ring-[3px] ring-[var(--l-gold)] ring-offset-2 ring-offset-[var(--l-paper)]", k === bad && "l-pulse ring-[3px] ring-[var(--l-coral)] ring-offset-2 ring-offset-[var(--l-paper)]", k === fixed && "l-pop-in")}>
          <BlockPill op={CARD_OP[c]} size="md" />
        </span>
      ))}
    </div>
  );
}

function ProgramDemo({ frame }: { frame: number }) {
  const cards: Card[] = frame === 2 ? ["R", "R", "R"] : ["R", "R", "R", "R"];
  const run = useRun(cards, frame >= 1 ? frame : 0);
  const pos = frame === 0 ? 0 : run.pos;
  const arrived = pos === 4;
  return (
    <div className="flex flex-col items-center gap-5">
      <Cards cards={cards} at={frame >= 1 ? run.i : -1} />
      <Path pos={pos} goal={4} mood={run.done ? (arrived ? "🎉" : "🤔") : undefined} />
    </div>
  );
}

function BugDemo({ frame }: { frame: number }) {
  const cards: Card[] = frame === 2 ? ["R", "R", "R", "R"] : ["R", "R", "L", "R"];
  const run = useRun(cards, frame === 0 || frame === 2 ? frame + 1 : 0);
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative">
        <Cards cards={cards} at={frame === 1 ? -1 : run.i} bad={frame === 1 ? 2 : undefined} fixed={frame === 2 ? 2 : undefined} />
        {frame === 1 && <Glyph e="🔍" size={60} className="l-pop-in absolute -top-10 left-1/2" />}
      </div>
      <Path pos={frame === 1 ? 1 : run.pos} goal={4} mood={run.done ? (frame === 2 ? "🎉" : "🐞") : frame === 1 ? "🐞" : undefined} />
    </div>
  );
}

function LoopDemo({ frame }: { frame: number }) {
  const claps: Card[] = ["clap", "clap", "clap", "clap", "clap", "clap"];
  const run = useRun(claps, frame === 0 ? 1 : frame === 2 ? 3 : 0);
  const n = run.i < 0 ? 0 : Math.min(6, run.i + 1);
  return (
    <div className="flex flex-col items-center gap-6">
      {frame === 0 ? (
        <Cards cards={claps} at={run.i} />
      ) : (
        <div className="l-pop-in flex items-center gap-3">
          <LoopBlock times={6}>
            <span className={cn("rounded-[18px]", frame === 2 && run.i >= 0 && run.i < 6 && "ring-[3px] ring-[var(--l-gold)]")}>
              <BlockPill op="clap" />
            </span>
          </LoopBlock>
          <span key={n} className={cn("min-w-[84px] text-center font-display text-lg font-bold text-[var(--l-ink-2)]", frame === 2 && run.i >= 0 && run.i < 6 ? "l-pop-in" : "opacity-0")}>{n} of 6</span>
        </div>
      )}
      <div className="flex items-center gap-6">
        <span key={run.i} className={cn("text-7xl", run.i >= 0 && run.i < 6 && "l-hop")}><Glyph e="🤖" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /></span>
        <span className="font-display text-5xl font-extrabold text-[var(--l-ink)]"><Glyph e="👏" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> × {n}</span>
      </div>
      {frame >= 1 && <span className="l-pop-in rounded-full bg-[var(--l-green)]/25 px-4 py-1.5 font-display text-xl font-extrabold text-[var(--l-green-ink)]">6 blocks <To /> 1 loop</span>}
    </div>
  );
}

/** The robot out in the weather, with what the if chose for it. Drawn on the robot's own 100 × 100 board, so
 *  the umbrella is over its head and the sunglasses sit on its eyes. */
function OutsideRobot({ wears, size }: { wears?: "umbrella" | "sunglasses"; size: number }) {
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      {wears === "umbrella" && (
        <svg viewBox="0 0 100 100" className="l-pop-in absolute inset-0 overflow-visible" style={{ transformOrigin: "90% 70%" }} aria-hidden>
          <g transform="translate(88 -24) rotate(-9)" stroke="#2a2f45" strokeLinecap="round" strokeLinejoin="round">
            <path d="M0 20 V104 Q0 117 12 115" fill="none" strokeWidth="9.5" />
            <path d="M0 20 V104 Q0 117 12 115" fill="none" stroke="#b07a44" strokeWidth="4.6" />
            <path d="M0 -38 V-47" strokeWidth="5" />
            <path d="M-76 26 Q-70 -34 0 -38 Q70 -34 76 26 Q62 14 50 24 Q38 14 25 25 Q12 15 0 25 Q-12 15 -25 25 Q-38 14 -50 24 Q-62 14 -76 26 Z" fill="#8b6cff" strokeWidth="3.6" />
            <path d="M-76 26 Q-70 -34 0 -38 Q-40 -22 -50 24 Q-62 14 -76 26 Z M0 -38 Q-20 -12 -25 25 Q-12 15 0 25 Z M0 -38 Q22 -12 25 25 Q38 14 50 24 Q42 -20 0 -38 Z" fill="#a893ff" stroke="none" opacity="0.75" />
            <path d="M0 -38 Q-20 -12 -25 25 M0 -38 Q20 -12 25 25 M0 -38 Q-42 -22 -50 24 M0 -38 Q42 -22 50 24" fill="none" strokeWidth="2.4" opacity="0.55" />
          </g>
        </svg>
      )}
      <Glyph e="🤖" size={size} className="relative" />
      {wears === "sunglasses" && (
        <svg viewBox="0 0 100 100" className="l-pop-in absolute inset-0" aria-hidden>
          <path d="M18 46 L27 47 M82 46 L73 47" stroke="#ff7363" strokeWidth="4" strokeLinecap="round" />
          <path d="M47 48 Q50 44.5 53 48" fill="none" stroke="#ff7363" strokeWidth="3.4" />
          {[26, 52].map((x) => (
            <g key={x}>
              <rect x={x} y={41.5} width={22} height={18} rx={7} fill="#171b2c" stroke="#ff7363" strokeWidth="3" />
              <path d={`M${x + 5.5} 55.5 L${x + 12.5} 45`} stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
            </g>
          ))}
        </svg>
      )}
    </span>
  );
}

function IfDemo({ frame }: { frame: number }) {
  const rainy = frame === 1;
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex items-center gap-3 rounded-[22px] px-4 py-3 font-display text-xl font-bold" style={blockFace(lookOf("if").color, lookOf("if").edge)}>
        <BlockIcon e="❓" size={37} /> If
        <span className={cn("rounded-xl bg-white px-3 py-1 text-[#6b2bb5]", frame === 1 && "bg-[#cdf6e0] text-[#0b5c3a]", frame === 2 && "bg-[#fbd5ce] text-[#97311f]")}>
          <Glyph e="🌧️" size="1.2em" className="mr-1 inline-block align-[-0.25em]" /> raining? {frame > 0 && <YesNo yes={frame === 1} />}
        </span>
        <span className={cn("rounded-xl bg-white/85 px-3 py-1 text-[var(--l-ink)]", frame === 1 && "ring-4 ring-[var(--l-gold)]")}><Glyph e="☂️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> umbrella</span>
        <span className="text-white/90">else</span>
        <span className={cn("rounded-xl bg-white/85 px-3 py-1 text-[var(--l-ink)]", frame === 2 && "ring-4 ring-[var(--l-gold)]")}><Glyph e="🕶️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> sunglasses</span>
      </div>
      <div className="relative flex h-[216px] w-[460px] items-end justify-center overflow-hidden rounded-[26px] transition-[background] duration-500" style={{ background: frame === 0 ? "linear-gradient(#cbd5e1,#e6ebf2)" : rainy ? "linear-gradient(#5c6b82,#94a3b8)" : "linear-gradient(#7dd3fc,#e0f2fe)" }}>
        <Glyph key={`w${frame}`} e={frame === 0 ? "❔" : rainy ? "🌧️" : "☀️"} size={70} className="l-pop-in absolute left-5 top-4" />
        {rainy && <span className="l-rain pointer-events-none absolute inset-0" />}
        <span key={frame} className="l-hop relative mb-3">
          <OutsideRobot size={112} wears={frame === 0 ? undefined : rainy ? "umbrella" : "sunglasses"} />
        </span>
      </div>
    </div>
  );
}

function UntilDemo({ frame }: { frame: number }) {
  const [p, setP] = useState(0);
  const [checks, setChecks] = useState<boolean[]>([]);
  const { later, stop } = useRunTimers();
  useEffect(() => {
    if (frame < 1) return;
    let x = 0;
    for (let k = 0; k < 5; k++) {
      later(() => {
        const atDoor = x === 4;
        setChecks((c) => [...c, atDoor]);
        sfx("beep");
        if (!atDoor) {
          later(() => {
            x += 1;
            setP(x);
            sfx("move");
          }, 380);
        }
      }, 600 + k * 900);
    }
    return stop;
    // Runs once when the walking frame starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);
  const lastCheck = checks[checks.length - 1];
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex items-center gap-3 rounded-[22px] px-4 py-3 font-display text-xl font-bold" style={blockFace(lookOf("until").color, lookOf("until").edge)}>
        <BlockIcon e="🔁" size={37} /> Repeat until
        <span className={cn("rounded-xl bg-white px-3 py-1 text-[#a84d0f]", lastCheck === true && "bg-[#cdf6e0] text-[#0b5c3a]", lastCheck === false && "bg-[#fbd5ce] text-[#97311f]")}>
          <Glyph e="🚪" size="1.2em" className="mr-1 inline-block align-[-0.25em]" /> at the door? {lastCheck !== undefined && <YesNo yes={lastCheck} />}
        </span>
        <BlockPill op="right" size="sm" />
      </div>
      <Path pos={p} goal={4} goalEmoji="🚪" mood={lastCheck ? "🎉" : undefined} />
      {/* (Its row is there from the start, so nothing moves when the checks begin.) */}
      <span className={cn("flex min-h-7 items-center gap-1.5 font-display text-lg font-bold text-[var(--l-ink-2)]", frame < 1 && "invisible")}>
        Checks: {checks.map((c, i) => <YesNo key={i} yes={c} className={cn("l-pop-in", c ? "text-[var(--l-green-ink)]" : "text-[var(--l-coral-ink)]")} />)}
      </span>
    </div>
  );
}

function FunctionDemo({ frame }: { frame: number }) {
  const steps: Card[] = ["wave", "spin", "clap"];
  const run = useRun([...steps, ...steps], frame === 2 ? 3 : 0);
  const move = run.i >= 0 && run.i < 6 ? CARD_OP[[...steps, ...steps][run.i]] : null;
  return (
    <div className="flex items-center gap-10">
      <div className="flex w-[400px] flex-col items-center gap-4">
        {frame === 0 ? (
          <Cards cards={steps} at={-1} />
        ) : (
          <div className="l-pop-in rounded-[22px] p-3" style={blockFace(lookOf("def").color, lookOf("def").edge)}>
            <span className="mb-2 flex items-center gap-2 font-display text-xl font-bold"><BlockIcon e="🧩" size={35} /> dance =</span>
            <div className="l-inside flex gap-2 !p-2">
              {steps.map((c) => (
                <BlockPill key={c} op={CARD_OP[c]} size="sm" />
              ))}
            </div>
          </div>
        )}
        {frame === 2 && (
          <div className="flex gap-3">
            {[0, 1].map((k) => (
              <span key={k} className={cn("l-pop-in rounded-[18px] transition-transform", run.i >= k * 3 && run.i < k * 3 + 3 && "scale-105 ring-[3px] ring-[var(--l-gold)] ring-offset-2 ring-offset-[var(--l-paper)]")}>
                <BlockPill op="call" block={{ op: "call", name: "dance" }} />
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex w-[190px] flex-col items-center gap-3">
        <span key={run.i} className={cn("block", move && "l-hop")}><Glyph e="🤖" size={132} /></span>
        <span className={cn("whitespace-nowrap font-display text-xl font-extrabold text-[var(--l-ink)]", frame !== 2 && "invisible")}>2 blocks <To /> {Math.max(0, Math.min(6, run.i + 1))} moves</span>
      </div>
    </div>
  );
}

function VariableDemo({ frame }: { frame: number }) {
  const [v, setV] = useState(0);
  const { later, stop } = useRunTimers();
  useEffect(() => {
    if (frame !== 1) return;
    [1, 2, 3].forEach((n, k) =>
      later(() => {
        setV(n);
        sfx("shell");
      }, 700 + k * 900),
    );
    return stop;
    // Runs once on the counting frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);
  const shown = frame === 0 ? 0 : frame === 2 ? 3 : v;
  return (
    <div className="grid grid-cols-[236px_auto_236px] items-center gap-6">
      <span className="flex justify-end">{frame === 1 && <code className="l-pop-in whitespace-nowrap rounded-xl bg-[#0f172a] px-4 py-2.5 font-mono text-xl text-[#e2e8f0]">coins = coins + 1</code>}</span>
      <div className="relative flex flex-col items-center">
        <span className="rounded-t-[14px] bg-[var(--l-orange)] px-5 pb-1 pt-1.5 font-mono text-lg font-bold text-[#4a2206]">coins</span>
        <span className="flex h-32 w-40 items-center justify-center rounded-[24px] border-[4px] border-[var(--l-orange)] bg-white font-display text-7xl font-extrabold text-[var(--l-ink)]">
          <span key={shown} className="l-pop-in">{shown}</span>
        </span>
        {frame === 1 && v > 0 && <span key={`c${v}`} className="l-float-num absolute -top-4 text-5xl"><Glyph e="🪙" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /></span>}
      </div>
      <div className="flex flex-col items-start gap-2.5 font-display text-xl font-extrabold">
        {frame === 2 && (
          <>
            <span className="l-pop-in rounded-full bg-[var(--l-gold)]/25 px-4 py-1.5 text-[var(--l-gold-ink)]"><Glyph e="🏆" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> score: 3</span>
            <span className="l-pop-in rounded-full bg-[var(--l-coral)]/25 px-4 py-1.5 text-[var(--l-coral-ink)]" style={{ animationDelay: "120ms" }}><Glyph e="❤️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> lives: 2</span>
            <span className="l-pop-in rounded-full bg-[var(--l-blue)]/20 px-4 py-1.5 text-[var(--l-blue-ink)]" style={{ animationDelay: "240ms" }}><Glyph e="⏱️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> time: 30</span>
          </>
        )}
      </div>
    </div>
  );
}

const EVENT_KINDS: [string, string][] = [["👆", "a tap"], ["🖱️", "a click"], ["⌨️", "a key"], ["⏰", "a timer"]];
function EventDemo({ frame }: { frame: number }) {
  const [hops, setHops] = useState(0);
  return (
    <div className="flex w-[560px] flex-col items-center gap-3">
      <div className="flex items-center gap-3 rounded-[22px] bg-[var(--l-gold)] px-4 py-3 font-display text-xl font-bold text-[#4a3200]">
        <Glyph e="⚡" size="1.2em" className="mr-1 inline-block align-[-0.25em]" /> When <span className="rounded-xl bg-white px-3 py-1"><Glyph e="🐸" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> tapped</span> <To className="mx-0" /> <span className="rounded-xl bg-white px-3 py-1"><Glyph e="⬆️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> jump</span>
      </div>
      <button
        type="button"
        disabled={frame === 0}
        onClick={() => {
          sfx("pop");
          setHops((h) => h + 1);
        }}
        className={cn("rounded-full px-4 pb-1 pt-3", frame === 1 && hops === 0 && "l-pulse")}
        aria-label="Tap the frog"
      >
        <span key={hops} className={cn("block", hops > 0 && "l-hop")}><Glyph e="🐸" size={120} /></span>
      </button>
      {frame < 2 ? (
        <span className={cn("flex h-[46px] items-center gap-2 font-display text-xl font-extrabold text-[var(--l-ink)]", frame === 0 && "invisible")}>
          {hops === 0 ? <><Glyph e="👆" size={30} /> Tap the frog</> : `Jumps: ${hops}`}
        </span>
      ) : (
        <span className="flex h-[46px] items-center gap-2.5 font-display text-lg font-bold text-[var(--l-ink)]">
          {EVENT_KINDS.map(([e, name], i) => (
            <span key={name} className="l-pop-in flex items-center gap-2 whitespace-nowrap rounded-full bg-[var(--l-card-2)] py-1.5 pl-2 pr-4" style={{ animationDelay: `${i * 110}ms` }}>
              <Glyph e={e} size={32} /> {name}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

function AlgorithmDemo({ frame }: { frame: number }) {
  const nums = [3, 7, 2, 9, 4];
  const [k, setK] = useState(-1);
  const { later, stop } = useRunTimers();
  useEffect(() => {
    if (frame < 1) return;
    later(() => setK(-1), 0);
    nums.forEach((_, i) => later(() => (setK(i), sfx("beep")), 600 + i * 800));
    return stop;
    // One walk-through per frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);
  const best = k < 0 ? null : Math.max(...nums.slice(0, k + 1));
  return (
    <div className="flex flex-col items-center gap-5">
      <span className="font-display text-xl font-extrabold text-[var(--l-ink)]">Find the biggest number</span>
      <div className="flex gap-3">
        {nums.map((n, i) => (
          <span key={i} className={cn("flex h-24 w-20 items-center justify-center rounded-[20px] bg-[#fdfcf9] font-display text-4xl font-extrabold text-[var(--l-ink)] shadow-[inset_0_0_0_1.5px_var(--l-line)] transition-transform duration-300", i === k && "scale-110 ring-[3px] ring-[var(--l-gold)]", best === n && k >= i && "bg-[#d3f3e1]")}>
            {n}
          </span>
        ))}
      </div>
      {frame >= 1 && (
        <div className="flex flex-col items-center gap-1 font-display text-xl font-bold text-[var(--l-ink-2)]">
          <span>1. Look at each card, one at a time.</span>
          <span>2. If it&apos;s bigger than the best so far, it&apos;s the new best.</span>
          <span className="l-pop-in mt-1 rounded-full bg-[var(--l-gold)]/25 px-4 py-1 font-extrabold text-[var(--l-gold-ink)]">Best so far: {best ?? "none yet"}</span>
        </div>
      )}
    </div>
  );
}

function BinaryDemo({ frame }: { frame: number }) {
  const vals = [8, 4, 2, 1];
  const on = frame === 0 ? [false, false, false, true] : frame === 1 ? [false, false, false, false] : [false, true, false, true];
  const total = vals.reduce((s, v, i) => s + (on[i] ? v : 0), 0);
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex gap-5">
        {vals.map((v, i) => (
          <div key={v} className="flex flex-col items-center gap-2">
            <Glyph e="💡" size={88} className={cn("transition-all", on[i] ? "drop-shadow-[0_0_24px_rgba(250,204,21,0.9)]" : "opacity-30 grayscale")} />
            <span className="font-mono text-2xl font-bold text-[var(--l-ink)]">{on[i] ? 1 : 0}</span>
            {frame >= 1 && <span className="rounded-full bg-[var(--l-card-2)] px-3 py-0.5 font-display text-xl font-extrabold text-[var(--l-ink)]">{v}</span>}
          </div>
        ))}
      </div>
      {frame === 2 && <span className="l-pop-in rounded-full bg-[var(--l-green)]/25 px-5 py-2 font-display text-3xl font-extrabold text-[var(--l-green-ink)]">4 + 1 = {total}</span>}
    </div>
  );
}

/** Bubble sort, one compare at a time: the two being compared are gold, they glide past each other to swap,
 *  and a bar that has reached its place turns green. */
function SortingDemo({ frame }: { frame: number }) {
  const start = [5, 2, 4, 1, 3];
  const [arr, setArr] = useState(start);
  const [cmp, setCmp] = useState<number | null>(null);
  const [home, setHome] = useState(0);
  const { later, stop } = useRunTimers();
  useEffect(() => {
    if (frame === 0) return;
    const a = frame === 1 ? [...start] : [2, 4, 1, 3, 5];
    const first = [...a];
    later(() => (setArr(first), setCmp(null), setHome(frame === 1 ? 0 : 1)), 0);
    let t = 700;
    const from = frame === 1 ? 0 : 1;
    const passes = frame === 1 ? 1 : 4;
    for (let p = from; p < from + passes; p++) {
      for (let i = 0; i < a.length - 1 - p; i++) {
        const j = i;
        later(() => (setCmp(j), sfx("beep")), t);
        t += 480;
        if (a[i] > a[i + 1]) {
          [a[i], a[i + 1]] = [a[i + 1], a[i]];
          const snap = [...a];
          later(() => (setArr(snap), sfx("whoosh")), t);
          t += 480;
        }
      }
      const n = p + 1;
      later(() => (setCmp(null), setHome(n >= 4 ? 5 : n)), t);
      t += 200;
    }
    return stop;
    // One sorting run per frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);
  return (
    <div className="relative" style={{ width: 5 * 78 - 12, height: 212 }}>
      <span className="absolute inset-x-[-14px] bottom-0 h-[3px] rounded-full bg-[var(--l-line)]" aria-hidden />
      {start.map((v) => {
        const i = arr.indexOf(v);
        const looking = cmp !== null && (i === cmp || i === cmp + 1);
        const done = i >= arr.length - home;
        return (
          <span
            key={v}
            className="absolute bottom-[3px] left-0 flex w-[66px] items-start justify-center rounded-t-[16px] pt-1.5 font-display text-2xl font-extrabold"
            style={{
              height: 14 + v * 38,
              transform: `translateX(${i * 78}px)`,
              background: looking ? "var(--l-gold)" : done ? "var(--l-green)" : "var(--l-blue)",
              color: looking ? "#4a3200" : done ? "#04301f" : "#06223d",
              transition: "transform 420ms var(--ease-tide, ease-out), background-color 240ms, color 240ms",
              boxShadow: "inset 0 1.5px 0 rgba(255,255,255,0.45)",
            }}
          >
            {v}
          </span>
        );
      })}
    </div>
  );
}

function SearchDemo({ frame }: { frame: number }) {
  const lo = frame === 0 ? 1 : frame === 1 ? 9 : 13;
  const hi = frame === 0 ? 16 : 16;
  const guess = frame === 1 ? 8 : frame === 2 ? 12 : null;
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="grid grid-cols-8 gap-2">
        {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => (
          <span key={n} className={cn("flex h-14 w-14 items-center justify-center rounded-xl font-display text-xl font-extrabold transition-all duration-500", n >= lo && n <= hi ? "bg-[#fdfcf9] text-[var(--l-ink)] shadow-[inset_0_0_0_1.5px_var(--l-line)]" : "bg-[var(--l-card-2)] text-[#8a94a3] line-through decoration-2", n === guess && "ring-[3px] ring-[var(--l-gold)]")}>
            {n}
          </span>
        ))}
      </div>
      {guess && <span className="l-pop-in rounded-full bg-[var(--l-gold)]/25 px-4 py-1.5 font-display text-xl font-extrabold text-[var(--l-gold-ink)]">Guess {guess}? “Higher” <Glyph e="⬆️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /></span>}
      {frame === 2 && <span className="font-display text-xl font-extrabold text-[var(--l-ink)]">16 <To /> 8 <To /> 4 <To /> 2 <To /> 1</span>}
    </div>
  );
}

function CoordsDemo({ frame }: { frame: number }) {
  // Same convention as the Treasure Map game: each square has an address, counted from the
  // bottom-left square (0, 0): across first, then up.
  const C = 58;
  const COLS = 6;
  const ROWS = 5;
  const L = 34;
  const x = frame >= 1 ? 3 : 0;
  const y = frame >= 2 ? 2 : 0;
  const part = (on: boolean) => cn("rounded-xl px-2.5 transition-colors duration-500", on ? "bg-[var(--l-gold)]/40 text-[var(--l-gold-ink)]" : "text-[var(--l-ink)]");
  return (
    <div className="flex items-center gap-9">
      <div className="relative" style={{ width: L + COLS * C + 4, height: ROWS * C + 32 }}>
        {Array.from({ length: ROWS }, (_, r) =>
          Array.from({ length: COLS }, (_, c) => {
            const cy = ROWS - 1 - r;
            const across = frame >= 1 && cy === 0 && c <= x;
            const up = frame >= 2 && c === x && cy <= y;
            return <span key={`${r}-${c}`} className={cn("absolute rounded-[10px] bg-[#fdfcf9] shadow-[inset_0_0_0_1.5px_var(--l-line)] transition-colors duration-500", (across || up) && "bg-[#fbe5b4]")} style={{ left: L + c * C + 2, top: r * C + 2, width: C - 4, height: C - 4 }} />;
          }),
        )}
        {Array.from({ length: COLS }, (_, c) => (
          <span key={`x${c}`} className={cn("absolute text-center font-display text-lg font-extrabold", frame >= 1 && c === x ? "text-[var(--l-gold-ink)]" : "text-[var(--l-ink-2)]")} style={{ left: L + c * C, top: ROWS * C + 4, width: C }}>
            {c}
          </span>
        ))}
        {Array.from({ length: ROWS }, (_, r) => (
          <span key={`y${r}`} className={cn("absolute text-right font-display text-lg font-extrabold", frame >= 2 && r === y ? "text-[var(--l-gold-ink)]" : "text-[var(--l-ink-2)]")} style={{ left: 0, top: (ROWS - 1 - r) * C + C / 2 - 13, width: L - 8 }}>
            {r}
          </span>
        ))}
        <span className="absolute flex items-center justify-center text-5xl" style={{ left: L, top: 0, width: C, height: C, transform: `translate(${x * C}px, ${(ROWS - 1 - y) * C}px)`, transition: "transform 700ms var(--ease-tide, ease-out)" }}>
          <Glyph e={frame === 2 ? "💎" : "📍"} size={46} />
        </span>
      </div>
      <div className="flex w-[210px] flex-col items-center gap-3">
        <span className="whitespace-nowrap font-display text-[56px] font-extrabold leading-none text-[var(--l-ink-2)]">
          (<span className={part(frame === 1)}>{x}</span>, <span className={part(frame === 2)}>{y}</span>)
        </span>
        <span className="whitespace-nowrap font-display text-xl font-bold text-[var(--l-ink-2)]">{frame === 0 ? "across, up" : frame === 1 ? "3 across" : "3 across, 2 up"}</span>
      </div>
    </div>
  );
}

function MachineDemo({ frame }: { frame: number }) {
  const input = frame === 2 ? 5 : 3;
  return (
    <div className="flex items-center gap-4">
      <span key={`in${frame}`} className={cn("flex h-20 w-20 items-center justify-center rounded-full bg-[var(--l-blue)] font-display text-4xl font-extrabold text-[#06223d]", frame >= 1 && "l-pop-in")}>{input}</span>
      <Glyph e="➡️" size={48} />
      <div className="l-machinebox h-36 w-44">
        <Glyph e="⚙️" size={48} className={cn("", frame >= 1 && "l-spin-slow")} />
        <span className="text-3xl font-extrabold">× 2</span>
      </div>
      <Glyph e="➡️" size={48} />
      <span key={`out${frame}`} className={cn("flex h-20 w-20 items-center justify-center rounded-full font-display text-4xl font-extrabold", frame >= 1 ? "l-pop-in bg-[var(--l-green)] text-[#04301f]" : "bg-[var(--l-card-3)] text-[var(--l-ink-2)]")} style={{ animationDelay: "600ms" }}>
        {frame >= 1 ? input * 2 : "?"}
      </span>
    </div>
  );
}

function LogicDemo({ frame }: { frame: number }) {
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  const g = frame === 0 ? "AND" : frame === 1 ? "OR" : "NOT";
  const out = g === "AND" ? a && b : g === "OR" ? a || b : !a;
  return (
    <div className="flex items-center gap-5">
      <div className="flex flex-col gap-3">
        {[["A", a, setA] as const, ...(g === "NOT" ? [] : [["B", b, setB] as const])].map(([name, v, set]) => (
          <button key={name} type="button" onClick={() => (sfx("tap"), set(!v))} aria-pressed={v} className="l-switchbox h-16 w-32 text-[21px]">
            {name}: {v ? "On" : "Off"}
          </button>
        ))}
      </div>
      <Glyph e="➡️" size={48} />
      <span className="l-machinebox h-24 w-28 text-3xl font-extrabold">{g}</span>
      <Glyph e="➡️" size={48} />
      <Glyph e="💡" size={112} className={cn("transition-all", out ? "drop-shadow-[0_0_28px_rgba(250,204,21,0.95)]" : "opacity-30 grayscale")} />
    </div>
  );
}

function CipherDemo({ frame }: { frame: number }) {
  const letters = "ABCDEFGH".split("");
  const word = frame === 2 ? ["H", "I"] : ["A", "B"];
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex gap-1.5">
        {letters.map((l, i) => (
          <div key={l} className="flex flex-col items-center gap-1">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#fdfcf9] font-mono text-2xl font-bold text-[var(--l-ink)] shadow-[inset_0_0_0_1.5px_var(--l-line)]">{l}</span>
            {frame >= 1 && <span className="l-pop-in text-xl" style={{ animationDelay: `${i * 60}ms` }}><Glyph e="⬇️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /></span>}
            {frame >= 1 && <span className="l-pop-in flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--l-violet)]/20 font-mono text-2xl font-bold text-[var(--l-violet-ink)]" style={{ animationDelay: `${i * 60}ms` }}>{String.fromCharCode(l.charCodeAt(0) + 1)}</span>}
          </div>
        ))}
      </div>
      {frame === 2 && (
        <span className="l-pop-in rounded-full bg-[var(--l-gold)]/25 px-5 py-2 font-mono text-3xl font-bold text-[var(--l-gold-ink)]">
          {word.join("")} <To /> {word.map((l) => String.fromCharCode(l.charCodeAt(0) + 1)).join("")}
        </span>
      )}
    </div>
  );
}

function NestedDemo({ frame }: { frame: number }) {
  const [n, setN] = useState(0);
  const { later, stop } = useRunTimers();
  useEffect(() => {
    later(() => setN(0), 0);
    if (frame === 0) return stop;
    const total = frame === 1 ? 4 : 12;
    for (let k = 1; k <= total; k++) later(() => (setN(k), sfx("pop")), 400 + k * 260);
    return stop;
    // One drawing run per frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);
  return (
    <div className="flex items-center gap-8">
      <LoopBlock times={3}>
        <span className={cn("rounded-[22px]", frame === 1 && "ring-[3px] ring-[var(--l-gold)]")}>
          <LoopBlock times={4}>
            <Glyph e="⭐" size={34} />
          </LoopBlock>
        </span>
      </LoopBlock>
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className={cn("text-4xl transition-all", i < n ? "l-pop-in" : "opacity-15 grayscale")}><Glyph e="⭐" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /></span>
        ))}
      </div>
    </div>
  );
}

function DataDemo({ frame }: { frame: number }) {
  const row = ["r", "r", "r", "w", "w", "r"];
  const col: Record<string, string> = { r: "#ef4444", w: "#f8fafc" };
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex gap-1.5 rounded-[18px] bg-[#fdfcf9] p-2.5 shadow-[inset_0_0_0_1.5px_var(--l-line)]">
        {row.map((c, i) => (
          <span key={i} className="h-14 w-14 rounded-lg" style={{ background: col[c], boxShadow: "inset 0 0 0 2px #e2e8f0" }} />
        ))}
      </div>
      {frame >= 1 && <span className="l-pop-in font-mono text-2xl font-bold text-[var(--l-ink)]">red red red white white red</span>}
      {frame === 2 && <span className="l-pop-in rounded-full bg-[var(--l-green)]/25 px-5 py-2 font-mono text-2xl font-bold text-[var(--l-green-ink)]">3 red · 2 white · 1 red</span>}
    </div>
  );
}

function PythonDemo({ frame }: { frame: number }) {
  // The same program twice: as blocks (left) and as Python (right). The orange loop block and the
  // `for` line share a color, the inside block and the indented line share another — then the
  // indent lights up, and finally the program runs and prints.
  const inside = frame === 3 ? 'print("Ahoy!")' : "clap()";
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <LoopBlock times={3}>
        <span className="flex h-[54px] items-center gap-2 rounded-[18px] pl-[9px] pr-4 font-display text-[19px] font-bold" style={blockFace("#3b82f6", "#1d4ed8")}>
          <BlockIcon e={frame === 3 ? "💬" : "👏"} size={37} /> {frame === 3 ? "Say Ahoy!" : "Clap"}
        </span>
      </LoopBlock>
      <ArrowRight className="h-10 w-10 text-[var(--l-ink-2)]" strokeWidth={3} />
      <div className="l-screen min-w-[330px]">
        <div className="l-screen__bar font-mono text-[15px] text-[#a6b6ca]">program.py</div>
        <div className="p-4 font-mono text-[24px] leading-[1.7]">
          {frame === 0 ? (
            <span className="l-blink text-[#e2e8f0]">▍</span>
          ) : (
            <>
              <div key={`a${frame}`} className="l-pop-in rounded-md px-1 text-[#e2e8f0] ring-2 ring-[#d66617]">
                <span className="text-[#f472b6]">for</span> i <span className="text-[#f472b6]">in</span> <span className="text-[#f472b6]">range</span>(<span className="text-[#fbbf24]">3</span>):
              </div>
              <div key={`b${frame}`} className="l-pop-in relative mt-1 whitespace-pre rounded-md px-1 text-[#e2e8f0] ring-2 ring-[#3b82f6]" style={{ animationDelay: "250ms" }}>
                <span className={cn("rounded transition-colors duration-500", frame >= 2 && "bg-[#fbbf24]/45")}>{"    "}</span>
                {frame === 3 ? (
                  <>
                    <span className="text-[#f472b6]">print</span>(<span className="text-[#86efac]">&quot;Ahoy!&quot;</span>)
                  </>
                ) : (
                  <span className="text-[#7dd3fc]">{inside}</span>
                )}
              </div>
              {frame === 2 && <div className="l-pop-in mt-3 w-fit rounded-full bg-[var(--l-gold)] px-4 py-1.5 font-display text-base font-bold leading-none text-[#4a3200]">4 spaces: inside the loop</div>}
            </>
          )}
        </div>
        {frame === 3 && (
          <div className="border-t border-white/10 bg-black/60 px-4 py-2 font-mono text-xl text-[#a7f3d0]">
            {[0, 1, 2].map((i) => (
              <div key={i} className="l-pop-in" style={{ animationDelay: `${600 + i * 450}ms` }}>
                Ahoy!
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
