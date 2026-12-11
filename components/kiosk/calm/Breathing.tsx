"use client";

import { useEffect, useRef, useState } from "react";
import { HAPTIC, haptic, speak, startBreathSea, stopSpeaking, type BreathSea } from "@/lib/kiosk/feedback";

export type BreathPhase = "ready" | "in" | "hold" | "out";
/** In, hold, out — in seconds. Breathing out longer than in is what slows a body down. */
export type BreathPattern = { in: number; hold: number; out: number };
export const CALM_PATTERN: BreathPattern = { in: 4, hold: 1, out: 6 };

const READY_SECS = 3;
const WORDS: Record<BreathPhase, { title: string; line: string; say: string }> = {
  ready: { title: "Let's breathe", line: "Watch the lantern", say: "Let's take a slow breath together" },
  in: { title: "Breathe in", line: "The tide comes in", say: "Breathe in" },
  hold: { title: "Hold", line: "Nice and still", say: "Hold" },
  out: { title: "Breathe out", line: "The tide goes out", say: "And breathe out" },
};

/** Leads a few slow breaths: which part of the breath it is now, how long it lasts, and which
 *  breath. It says the words (spoken only for the first couple of breaths — after that the sea
 *  does it), and the sea swells and draws back in time. */
export function useBreathing({
  running,
  pattern = CALM_PATTERN,
  breaths,
  sound,
  haptics,
  voice,
  onDone,
}: {
  running: boolean;
  pattern?: BreathPattern;
  breaths: number;
  sound: boolean;
  haptics: boolean;
  voice: boolean;
  onDone: () => void;
}) {
  const [at, setAt] = useState<{ phase: BreathPhase; n: number }>({ phase: "ready", n: 0 });
  const { in: inhale, hold, out } = pattern;
  const secs = at.phase === "ready" ? READY_SECS : at.phase === "in" ? inhale : at.phase === "hold" ? hold : out;

  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  // The sound of the sea, for as long as they're breathing.
  const sea = useRef<BreathSea | null>(null);
  useEffect(() => {
    if (!running || !sound) return;
    const s = startBreathSea();
    sea.current = s;
    return () => {
      s?.stop();
      sea.current = null;
    };
  }, [running, sound]);

  useEffect(() => {
    if (!running) return;
    if (at.phase === "in") haptic(HAPTIC.breathIn, haptics);
    else if (at.phase === "out") haptic(HAPTIC.breathOut, haptics);
    if (at.phase === "in" || at.phase === "out") sea.current?.breathe(at.phase, secs);
    // A one-second pause is felt, not announced.
    if (voice && at.n < 2 && (at.phase !== "hold" || hold >= 2)) speak(WORDS[at.phase].say);
    const t = window.setTimeout(() => {
      if (at.phase === "ready") setAt({ phase: "in", n: 0 });
      else if (at.phase === "in" && hold > 0) setAt({ phase: "hold", n: at.n });
      else if (at.phase === "in" || at.phase === "hold") setAt({ phase: "out", n: at.n });
      else if (at.n + 1 >= breaths) done.current();
      else setAt({ phase: "in", n: at.n + 1 });
    }, secs * 1000);
    return () => window.clearTimeout(t);
  }, [at, running, secs, hold, breaths, haptics, voice]);

  useEffect(() => () => stopSpeaking(), []);

  const high = at.phase === "in" || at.phase === "hold";
  return {
    phase: at.phase,
    /** Which breath this is, from 0. */
    n: at.n,
    secs,
    /** For the sea behind it. */
    level: at.phase === "ready" ? 0.16 : high ? 1 : 0,
    light: at.phase === "ready" ? 0.4 : high ? 1 : 0.3,
  };
}

/** The words for this part of the breath, and a pearl for each breath. */
export function BreathWords({ phase, n, breaths, hold }: { phase: BreathPhase; n: number; breaths: number; hold: number }) {
  // A one-second hold would only flash past — the words stay on "Breathe in" through it.
  const shown: BreathPhase = phase === "hold" && hold < 2 ? "in" : phase;
  const w = WORDS[shown];
  return (
    <div className="calm-top" aria-live="polite">
      <div key={shown} className="calm-words">
        <p className="calm-word">{w.title}</p>
        <p className="calm-line">{w.line}</p>
      </div>
      <div className="mt-6 flex items-center justify-center gap-3" role="img" aria-label={`Breath ${Math.min(n + 1, breaths)} of ${breaths}`}>
        {Array.from({ length: breaths }, (_, i) => (
          <span key={i} className="calm-pearl" data-on={phase !== "ready" && i <= n ? true : undefined} />
        ))}
      </div>
    </div>
  );
}
