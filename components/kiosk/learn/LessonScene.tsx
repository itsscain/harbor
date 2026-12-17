"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import type { SubjectId } from "@/lib/learn/types";
import { SUBJECT_LOOK } from "@/lib/learn/curriculum";
import type { BoatLook } from "@/lib/learn/meta";
import { SideBoat } from "./KidBoat";
import type { PetReact } from "./boat/Pet";
import { Glyph } from "./art/Glyph";
import { Landmark } from "./Landmarks";

// The world a lesson happens in: open sea under a sky tinted by the subject (warm for reading,
// violet for math…), soft clouds drifting, sunlight, and waves rolling along the bottom — so a
// question sits on a scene, not on a flat color. Up top, the voyage: a lane of buoys (one per
// challenge) with the child's boat sailing toward the island.

const CLOUDS = [
  { x: 8, y: 9, s: 1, d: 0, dur: 90 },
  { x: 62, y: 5, s: 0.75, d: -30, dur: 110 },
  { x: 84, y: 17, s: 0.6, d: -60, dur: 130 },
];

/** A handful of stars, always in the same places (so nothing jumps between questions). */
const STARS = [
  [6, 12, 2], [14, 30, 1.5], [22, 8, 1.5], [31, 22, 2], [43, 10, 1.5], [52, 28, 1.5], [58, 4, 2], [70, 6, 1.5], [78, 24, 1.5], [88, 12, 2], [94, 30, 1.5], [37, 36, 1.5],
] as const;

export function LessonBackdrop({ subject, reduced, open = false }: { subject: SubjectId; /** (Kept for callers: Learn is one night world now.) */ dusk?: boolean; reduced?: boolean; /** Open water: nothing standing on the horizon (the finish screen's cards would half cover it). */ open?: boolean }) {
  const sl = SUBJECT_LOOK[subject];
  // Deep water at night; the subject lends it one hue, as light from the upper right.
  const sky = `radial-gradient(980px 470px at 80% -10%, ${sl.to}55 0%, ${sl.to}1f 40%, transparent 68%), radial-gradient(900px 520px at 6% 110%, rgba(22, 74, 112, 0.34) 0%, transparent 62%), linear-gradient(180deg, #10203a 0%, #0c182a 46%, #070f1b 100%)`;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden style={{ background: sky }}>
      {STARS.map(([x, y, s], i) => (
        <span key={i} className={cn("absolute rounded-full bg-white", !reduced && i % 3 === 0 && "l-twinkle")} style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, opacity: 0.5, animationDelay: `${i * 0.7}s`, animationDuration: "5.5s" } as CSSProperties} />
      ))}
      {/* A cloud or two, barely there. */}
      {CLOUDS.map((c, i) => (
        <svg key={i} viewBox="0 0 200 80" className={cn("absolute", !reduced && "l-cloud")} style={{ left: `${c.x}%`, top: `${c.y}%`, width: 220 * c.s, opacity: 0.055, animationDuration: `${c.dur * 1.6}s`, animationDelay: `${c.d}s` } as CSSProperties}>
          <path d="M30 70 Q6 70 8 52 Q10 36 30 38 Q34 16 60 18 Q76 2 100 14 Q122 4 138 22 Q164 18 168 40 Q192 42 190 58 Q188 72 166 70 Z" fill="#ffffff" />
        </svg>
      ))}
      {/* Each subject's own island on the horizon. */}
      <Horizon subject={subject} open={open} />
      {/* Two rows of swell rolling along the bottom. */}
      <div className="absolute inset-x-0 bottom-0 h-[15%] min-h-[84px]">
        <Waves className={cn("absolute inset-x-0 bottom-[26%] h-full opacity-70", !reduced && "l-wave-slow")} color="#122a47" />
        <Waves className={cn("absolute inset-x-0 -bottom-[4%] h-[86%]", !reduced && "l-wave-fast")} color="#0b1b30" />
      </div>
    </div>
  );
}

/** The horizon: one low ridge of land, and the subject's two places standing on it, one at each
 *  side (Landmarks.tsx). The left one stands clear of the companion's corner. */
function Horizon({ subject, open }: { subject: SubjectId; open: boolean }) {
  return (
    <>
      <svg viewBox="0 0 1200 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[12%] h-[12%] w-full" style={{ overflow: "visible" }}>
        <path d="M0 180 V44 Q170 8 340 36 Q520 64 700 34 Q880 6 1030 34 Q1120 50 1200 30 V180 Z" fill="#0f2037" />
      </svg>
      {!open && (
        <>
          <Landmark subject={subject} side="left" className="absolute bottom-[12.5%] left-[max(140px,11%)] w-[clamp(170px,19vw,270px)]" />
          <Landmark subject={subject} side="right" className="absolute bottom-[12.5%] right-[2.5%] w-[clamp(170px,19vw,270px)]" />
        </>
      )}
    </>
  );
}

function Waves({ className, color }: { className?: string; color: string }) {
  // Twice as wide as the screen and tiled, so sliding it left by half loops seamlessly.
  return (
    <div className={className} style={{ width: "200%" }}>
      {/* (Deeper than its box, so the next row's troughs never show what's behind the water.) */}
      <svg viewBox="0 0 1600 100" preserveAspectRatio="none" className="h-full w-full" style={{ overflow: "visible" }}>
        <path d="M0 40 Q100 10 200 40 T400 40 T600 40 T800 40 T1000 40 T1200 40 T1400 40 T1600 40 V136 H0 Z" fill={color} />
      </svg>
    </div>
  );
}

/** The voyage across the top: a buoy for each challenge, the boat sailing toward the island (or
 *  the Kraken on a boss level). */
export function SeaLane({ done, total, boss, look, reduced, hot, petReact }: { done: number; total: number; boss?: boolean; look: BoatLook; reduced?: boolean; hot?: boolean; petReact?: PetReact }) {
  const p = total ? Math.min(1, done / total) : 0;
  const n = Math.min(total, 14);
  // The boat (76px: the tallest one's flag still clears the top of the screen) sails from the lane's
  // start to just short of the island, never over the buttons beside the lane; the gold fill and the
  // buoys follow the boat's middle.
  const along = (f: number) => `calc(38px + ${f} * (100% - 116px))`;
  return (
    <div className="relative h-[84px] flex-1">
      {/* The lane (the boat floats on it by its waterline): the water sailed so far is gold. */}
      <div className="sea-lane__track">
        <div className="sea-lane__done" data-hot={hot || undefined} style={{ width: along(p) }} />
      </div>
      {/* Buoys: one for each challenge. */}
      {Array.from({ length: n }, (_, k) => {
        const at = (k + 1) / (n + 1);
        return <span key={k} className="sea-lane__buoy" data-passed={p >= at || undefined} style={{ left: along(at) }} />;
      })}
      {/* The island (or the Kraken) at the end. */}
      <span className={cn("absolute bottom-[4px] right-0 translate-x-[10%]", !reduced && "l-bob")} style={{ filter: "drop-shadow(0 6px 8px rgba(0,0,0,0.4))" }}>
        <Glyph e={boss ? "🐙" : "🏝️"} size={64} />
      </span>
      {/* The boat. */}
      <span className="absolute bottom-[4px] transition-[left] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ left: `calc(${p} * (100% - 116px))` }}>
        <SideBoat look={look} size={76} bob={!reduced} petReact={petReact} still={reduced} showTrail={hot} />
        {/* A splash each time it surges ahead. */}
        {done > 0 && !reduced && (
          <svg key={done} viewBox="0 0 60 30" className="l-splash pointer-events-none absolute -left-3 bottom-[10%] w-16" aria-hidden>
            <path d="M6 26 Q10 8 20 18 M26 24 Q30 2 38 16 M44 26 Q50 12 56 20" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="3" strokeLinecap="round" />
          </svg>
        )}
      </span>
    </div>
  );
}
