"use client";

import { useId, useMemo, type CSSProperties } from "react";

const COLORS = ["#f6c86b", "#7ed3e6", "#86d8b4", "#f2a58f", "#b9adff", "#fff3d6"];

/** A steady stream of "random" numbers from a seed — the same burst, however often it re-renders. */
function stream(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** The reward for finishing something: soft lights bloom out of the middle of the parent and
 *  drift up as they fade (the "Tide" motion in globals.css — nothing spins or snaps). Biased
 *  toward `accent` + warm gold when given. Still under reduced motion. Mount it (keyed) to play. */
export function Confetti({ count = 26, spread = 240, accent }: { count?: number; spread?: number; accent?: string }) {
  const id = useId();
  const lights = useMemo(() => {
    const rand = stream(id + count + (accent ?? ""));
    const palette = accent ? [accent, accent, "#f6c86b", "#fff3d6", "#ffe3a6"] : COLORS;
    return Array.from({ length: count }, () => {
      const ang = rand() * Math.PI * 2;
      const dist = spread * (0.28 + rand() * 0.72);
      const size = 7 + Math.round(rand() * 11);
      const c = palette[Math.floor(rand() * palette.length)];
      // Two in three are solid lights; the rest are bubbles (a ring with a bright edge).
      const bubble = rand() > 0.66;
      return {
        "--cx": `${Math.round(Math.cos(ang) * dist)}px`,
        "--cy": `${Math.round(Math.sin(ang) * dist * 0.8 - 30)}px`,
        "--cl": `${70 + Math.round(rand() * 90)}px`,
        "--cd": `${1500 + Math.round(rand() * 1100)}ms`,
        width: bubble ? size * 1.4 : size,
        height: bubble ? size * 1.4 : size,
        animationDelay: `${Math.round(rand() * 260)}ms`,
        background: bubble
          ? `radial-gradient(circle at 34% 30%, rgba(255,255,255,.75), transparent 42%), radial-gradient(circle, transparent 58%, color-mix(in srgb, ${c} 70%, transparent) 70%, transparent 100%)`
          : `radial-gradient(circle, #fff 0%, ${c} 38%, color-mix(in srgb, ${c} 0%, transparent) 100%)`,
      } as CSSProperties;
    });
  }, [id, count, spread, accent]);

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible" aria-hidden>
      <div className="relative h-0 w-0">
        {lights.map((style, i) => (
          <span key={i} className="confetti-bit" style={style} />
        ))}
      </div>
    </div>
  );
}
