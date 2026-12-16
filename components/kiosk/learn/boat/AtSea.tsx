"use client";

import type { CSSProperties, ReactNode } from "react";
import type { SkyWeather, Sun } from "@/lib/kiosk/sky";
import { HarborScene } from "../../rest/HarborScene";

// A child's boat on Harbor's own water: the same sky, lighthouse and swell the wall rests on
// (rest/HarborScene), with the boat between the swells, so it sits IN the sea and not on a picture
// of it. The Shipyard shows it at night; free sailing (SailMode) picks the hour and the weather.

/** An ordinary day on the water: the sun up at 6:45, down at 6:45. */
export const SEA_SUN: Sun = { rise: 6 * 60 + 45, set: 18 * 60 + 45 };
/** Early night: the moon is up on the left, the lighthouse is lit. */
export const SEA_NIGHT = 21 * 60 + 50;
/** Later on, the moon stands between the boat and the lighthouse (nothing hides it). */
export const SEA_LATE = 2 * 60 + 50;
/** A big moon, whatever the date. */
const MOON_MS = 10_974 * 86_400_000;

export function AtSea({ min = SEA_LATE, weather = "clear", small, children }: { min?: number; weather?: SkyWeather; small?: boolean; children: ReactNode }) {
  return (
    <div className="l-atsea" data-small={small || undefined}>
      <HarborScene now={MOON_MS} min={min} sun={SEA_SUN} weather={weather} boats={[]} onBoat={() => {}}>
        {children}
      </HarborScene>
    </div>
  );
}

/** Where the boat floats: `x` is how far across it is (0–100), its waterline sits on the near swell. */
export function Afloat({ size, x = 50, children }: { size: number; x?: number; children: ReactNode }) {
  return (
    <div className="l-afloat" style={{ "--size": `${size}px`, "--x": x } as CSSProperties}>
      {children}
    </div>
  );
}
