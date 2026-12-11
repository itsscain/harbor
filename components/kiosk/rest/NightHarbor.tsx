"use client";

import type { ReactNode } from "react";
import { HarborScene } from "./HarborScene";

/** A night a little before dawn, a gibbous moon over the island (fixed, so it's the same picture
 *  on every wall). */
const NIGHT_MIN = 3 * 60 + 30;
const MOON_MS = 10_974 * 86_400_000;
const SUN = { rise: 6 * 60 + 45, set: 18 * 60 + 45 };

/** The harbor at night, with the lighthouse dark or lit — the backdrop for a wall's first
 *  minutes (connect it, light it, choose a PIN) and for anything that should feel like the
 *  brand's front door. What's on top of it goes in `children`. */
export function NightHarbor({ lit, children }: { lit: boolean; children: ReactNode }) {
  return (
    <div className="first-run" data-wall="night" data-lit={lit || undefined}>
      <HarborScene now={MOON_MS} min={NIGHT_MIN} sun={SUN} weather="clear" boats={[]} onBoat={() => {}} lamp={lit ? 1 : 0} />
      <span className="first-run__shade" aria-hidden />
      <div className="first-run__content">{children}</div>
    </div>
  );
}
