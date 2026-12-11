"use client";

import { useEffect, useRef, useState } from "react";
import { play, haptic, HAPTIC } from "@/lib/kiosk/feedback";
import { NightHarbor } from "./rest/NightHarbor";
import { cn } from "@/lib/cn";

/** "Lighting the lighthouse" — the first thing a family sees their wall do. The harbor is dark;
 *  the lamp comes on, its beam sweeps out over the water, and it welcomes them home. Plays once,
 *  right after the wall is connected and before the PIN. A tap (or a few seconds) moves on. */
export function LightingMoment({ familyName, onDone }: { familyName?: string | null; onDone: () => void }) {
  const [lit, setLit] = useState(false);
  // Run the sequence once on mount; the latest onDone is kept aside so the re-renders that
  // pairing and syncing cause never restart the timer.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const t0 = window.setTimeout(() => {
      setLit(true);
      play("milestone");
      haptic(HAPTIC.milestone);
    }, 700);
    const t1 = window.setTimeout(() => done.current(), 6200);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, []);

  return (
    <NightHarbor lit={lit}>
      <button type="button" onClick={onDone} aria-label="Continue" className="absolute inset-0 cursor-pointer" />
      <div className="first-run__panel pointer-events-none">
        <p className={cn("font-display text-[clamp(40px,7vmin,68px)] font-extrabold leading-[1.02] tracking-tight text-white transition-[opacity,transform] duration-[1400ms] ease-[var(--ease-tide)]", lit ? "opacity-100" : "translate-y-3 opacity-0")} style={{ transitionDelay: lit ? "900ms" : "0ms" }}>
          Welcome home{familyName ? `, ${familyName}` : ""}.
        </p>
        <p className={cn("mt-4 text-[clamp(19px,3vmin,26px)] font-medium text-white/70 transition-opacity duration-[1400ms] ease-[var(--ease-tide)]", lit ? "opacity-100" : "opacity-0")} style={{ transitionDelay: lit ? "1700ms" : "0ms" }}>
          Your Harbor is lit.
        </p>
      </div>
    </NightHarbor>
  );
}
