"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Play, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { BoatLook } from "@/lib/learn/meta";
import { SAY, numberWord } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { Chunk } from "../kit";
import { TopBoat } from "../KidBoat";
import { Caption, FrameDots, Topic, type LessonFx } from "../acts/common";
import { BlockPill } from "./Editor";
import { SEA, blockFace } from "./blocks";
import { Glyph } from "../art/Glyph";

// Boat School: the lesson every child does once, before their first boat puzzle — and it can't be
// skipped. Hands-on, one idea at a time:
//   1. one block, one step (tap the arrow, press Play, watch one step);
//   2. count the squares to the island, then use exactly that many blocks;
//   3. too many blocks: the boat does EVERY block — it reaches the island, keeps going, and
//      crashes into the rock (the extras turn red);
//   4. take the extras away and it lands on the island.
// Every step waits for the child to do it AND for the words to finish, so nothing can be tapped
// past. Leaving the level is still possible; the tutorial simply starts again next time.

const COLS = 6; // boat · water · water · island · water · rock
const ISLAND = 3;
const ROCK = 5;
type Stage = "meet" | "play1" | "add3" | "play3" | "add5" | "play5" | "remove" | "play3b" | "rule";
const STAGES: Stage[] = ["meet", "play1", "add3", "play3", "add5", "play5", "remove", "play3b", "rule"];

export function BoatSchool({ fx, look, band, onDone }: { fx: LessonFx; look: BoatLook; band: "little" | "middle" | "big"; onDone: () => void }) {
  const [stage, setStage] = useState<Stage>("meet");
  const [blocks, setBlocks] = useState(0);
  const [boat, setBoat] = useState(0);
  const [bump, setBump] = useState(0);
  const [line, setLine] = useState<string>(SAY.bsMeet);
  const [canAct, setCanAct] = useState(false);
  const [running, setRunning] = useState(false);
  const [badges, setBadges] = useState(0);
  const [stepNo, setStepNo] = useState<number | null>(null);
  const [arrived, setArrived] = useState(false);
  const [extrasRed, setExtrasRed] = useState(false);
  const timers = useRef<number[]>([]);
  const token = useRef(0);
  const seaRef = useRef<HTMLDivElement | null>(null);

  const later = (fn: () => void, ms: number) => {
    const my = token.current;
    timers.current.push(window.setTimeout(() => my === token.current && fn(), ms));
  };
  useEffect(
    () => () => {
      token.current++;
      timers.current.forEach((t) => window.clearTimeout(t));
    },
    [],
  );

  /** Say a line; the next action unlocks only once it's been said (or after a while). */
  const speakThenUnlock = (text: string, after?: () => void) => {
    fx.setPrompt([text]);
    const my = token.current;
    let done = false;
    const finish = () => {
      if (done || my !== token.current) return;
      done = true;
      setCanAct(true);
      after?.();
    };
    void say(text).then(finish);
    later(finish, Math.max(4000, text.split(" ").length * 520));
  };
  /** Show a new line and say it. */
  const narrate = (text: string, after?: () => void) => {
    setLine(text);
    setCanAct(false);
    speakThenUnlock(text, after);
  };
  useEffect(() => {
    speakThenUnlock(SAY.bsMeet);
    // The first line, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goal = stage === "meet" ? 1 : stage === "add3" ? 3 : stage === "add5" ? 5 : null;
  const addArrow = () => {
    if (!canAct || goal === null || blocks >= goal) return;
    sfx("snap");
    const n = blocks + 1;
    setBlocks(n);
    if (n < goal) return;
    if (stage === "meet") {
      setStage("play1");
      narrate(SAY.bsPlay1);
    } else if (stage === "add3") {
      setStage("play3");
      narrate(SAY.bsPlay3);
    } else {
      setStage("play5");
      narrate(SAY.bsPlayExtra);
    }
  };

  const removeExtra = (k: number) => {
    if (stage !== "remove" || !canAct || k < ISLAND) return;
    sfx("tap");
    const n = blocks - 1;
    setBlocks(n);
    if (n === ISLAND) {
      setExtrasRed(false);
      setStage("play3b");
      narrate(SAY.bsTryAgain);
    }
  };

  /** Sail the program: one square per block, counting out loud; a rock stops the boat with a splash. */
  const run = () => {
    if (!canAct || running) return;
    setRunning(true);
    setArrived(false);
    setBoat(0);
    setBump(0);
    sfx("whoosh");
    const n = blocks;
    const pace = band === "little" ? 720 : 560;
    for (let k = 1; k <= n; k++)
      later(() => {
        setStepNo(k);
        if (k >= ROCK) {
          setBump((b) => b + 1);
          sfx("splash");
          return;
        }
        setBoat(k);
        sfx("move");
        if (band !== "big" || k <= ISLAND) void say(numberWord(k));
        if (k === ISLAND) setArrived(true);
      }, 450 + (k - 1) * pace);
    later(() => {
      setRunning(false);
      setStepNo(null);
      ranThrough(n);
    }, 450 + (n - 1) * pace + 900);
  };

  const ranThrough = (n: number) => {
    if (n === 1) {
      narrate(SAY.bsOneStep, () => {
        setBoat(0);
        setStage("add3");
        countSquares();
      });
    } else if (n === ISLAND && stage === "play3") {
      sfx("dock");
      fx.burst(seaRef.current, "star", 14);
      narrate(SAY.bsMadeIt, () => {
        setBoat(0);
        setArrived(false);
        setStage("add5");
        narrate(SAY.bsTooMany);
      });
    } else if (n > ISLAND) {
      setExtrasRed(true);
      narrate(SAY.bsCrash, () => {
        setStage("remove");
        narrate(SAY.bsRemove);
      });
    } else {
      sfx("dock");
      fx.burst(seaRef.current, "star", 16);
      setStage("rule");
      narrate(SAY.bsRule);
    }
  };

  /** "The island is three steps away — one, two, three": the squares light up as they're counted. */
  const countSquares = () => {
    setBadges(0);
    setLine(SAY.bsCount);
    setCanAct(false);
    void say(SAY.bsCount).then(() => {
      [1, 2, 3].forEach((k) =>
        later(() => {
          setBadges(k);
          sfx("count", k);
          void say(numberWord(k));
        }, k * 650),
      );
      later(() => narrate(SAY.bsAddTwo), 3 * 650 + 700);
    });
  };

  const C = 100;
  const expectArrow = canAct && goal !== null && blocks < goal;
  const expectPlay = canAct && !running && (stage === "play1" || stage === "play3" || stage === "play5" || stage === "play3b");
  const stageNo = STAGES.indexOf(stage);
  return (
    <div className="flex w-full max-w-[1000px] flex-col items-center gap-4">
      <div className="flex items-center gap-4">
        <Topic e="⛵">Boat School</Topic>
        <FrameDots at={stageNo} of={STAGES.length} label={`Step ${stageNo + 1} of ${STAGES.length}`} />
      </div>

      {/* The sea: boat, two squares of water, the island, open water, a rock. */}
      <div ref={seaRef} className="l-map relative overflow-hidden" style={{ width: C * COLS, height: C * 1.3, background: SEA }}>
        {Array.from({ length: COLS }, (_, x) => (
          <span key={x} className="absolute flex items-center justify-center" style={{ left: x * C, top: C * 0.15, width: C, height: C, boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.14)" }}>
            {x === ISLAND && <span className={cn(arrived && "l-boing")} style={{ fontSize: C * 0.7, lineHeight: 1 }}><Glyph e="🏝️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /></span>}
            {x === ISLAND && <span className="absolute inset-1 rounded-xl ring-4 ring-[var(--l-gold)]/70" />}
            {x === ROCK && <span style={{ fontSize: C * 0.72, lineHeight: 1 }}><Glyph e="🪨" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /></span>}
            {x >= 1 && x <= ISLAND && badges >= x && (
              <span className="l-pop-in absolute -top-1 right-1 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--l-gold)] font-display text-xl font-extrabold text-[#4a3200]">{x}</span>
            )}
          </span>
        ))}
        <span className="absolute flex items-center justify-center" style={{ left: 0, top: C * 0.15, width: C, height: C, transform: `translateX(${boat * C}px)`, transition: "transform 420ms cubic-bezier(0.34,1.3,0.64,1)" }}>
          <span key={`shake${bump}`} className={cn(bump > 0 && "l-shake")}>
            <TopBoat look={look} size={C * 0.9} />
          </span>
          {stepNo !== null && (
            <span key={`step${stepNo}`} className="l-pop-in absolute -top-2 left-1/2 -translate-x-1/2 l-paper rounded-full px-2.5 font-display text-lg font-extrabold text-[var(--l-ink)]">
              {stepNo}
            </span>
          )}
        </span>
        {bump > 0 && stage !== "rule" && (
          <span key={`b${bump}`} className="l-pop-in pointer-events-none absolute flex items-center justify-center" style={{ left: (ROCK - 0.5) * C, top: C * 0.15, width: C, height: C, fontSize: C * 0.6 }}>
            <Glyph e="💦" size={C * 0.72} />
          </span>
        )}
        {arrived && running && blocks > ISLAND && (
          <span className="l-pop-in absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/95 px-4 py-1 font-display text-base font-extrabold text-[var(--l-ink)]"><Glyph e="🏝️" size="1.25em" className="mx-[0.1em] inline-block align-[-0.28em]" /> It made it, but there are more blocks</span>
        )}
      </div>

      {/* What to do now (read aloud; the speaker says it again). */}
      <Caption key={line} parts={[line]}>{line}</Caption>

      {/* The program: one pill per block. The extras turn red — tap them to take them away. */}
      <div className="l-panel flex min-h-[96px] w-full max-w-[880px] flex-wrap items-center gap-3 !rounded-[26px] px-5 py-3.5" data-flat>
        <span className="font-display text-[18px] font-bold text-[var(--l-ink-2)]">Your program</span>
        {blocks === 0 && <span className="rounded-[18px] border-2 border-dashed border-[var(--l-line-2)] px-5 py-3.5 font-display text-base font-medium text-[var(--l-ink-2)]">No blocks yet</span>}
        {Array.from({ length: blocks }, (_, k) => {
          const extra = extrasRed && k >= ISLAND;
          return (
            <button key={k} type="button" disabled={!extra || !canAct} onClick={() => removeExtra(k)} className={cn("relative rounded-[18px]", extra && canAct && "l-hint")} aria-label={extra ? "Take away this extra block" : `block ${k + 1}`}>
              <BlockPill op="right" style={extra ? blockFace("#d9503f", "#a93728") : undefined} />
              {extra && <span className="absolute -right-2 -top-3 inline-flex items-center gap-1 rounded-full bg-white py-0.5 pl-2.5 pr-1.5 font-display text-sm font-bold text-[var(--l-coral-ink)]">extra <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /></span>}
              <span className="absolute -bottom-[19px] left-1/2 -translate-x-1/2 font-mono text-sm font-medium text-[var(--l-ink-3)]">{k + 1}</span>
            </button>
          );
        })}
      </div>

      {/* The controls: the arrow block and Play. A pointing hand shows what to do next. */}
      <div className="flex items-center gap-6 pt-2">
        <div className="relative">
          <button type="button" onClick={addArrow} disabled={!expectArrow} className={cn("rounded-[18px] transition-[transform,opacity] active:translate-y-0.5", !expectArrow && "opacity-40")} aria-label="Add an arrow block">
            <BlockPill op="right" size="lg" />
          </button>
          {expectArrow && <Glyph e="👆" size={60} className="l-bob pointer-events-none absolute -bottom-12 left-1/2 -translate-x-1/2" />}
        </div>
        {stage === "rule" ? (
          canAct && (
            <Chunk tone="green" onClick={() => (sfx("star"), onDone())} className="l-pulse flex h-[72px] items-center gap-3 rounded-full px-10 font-display text-[26px] font-extrabold">
              I got it <Check className="h-7 w-7" strokeWidth={3} aria-hidden />
            </Chunk>
          )
        ) : (
          <div className="relative">
            <Chunk tone="green" disabled={!expectPlay} onClick={run} className={cn("flex h-[72px] items-center gap-3 rounded-full px-11 font-display text-[26px] font-extrabold", !expectPlay && "opacity-40")}>
              <Play className="h-7 w-7" fill="currentColor" strokeWidth={0} /> Play
            </Chunk>
            {expectPlay && <Glyph e="👆" size={60} className="l-bob pointer-events-none absolute -bottom-12 left-1/2 -translate-x-1/2" />}
          </div>
        )}
      </div>
    </div>
  );
}
