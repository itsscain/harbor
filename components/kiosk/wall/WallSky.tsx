"use client";

import { daypartFor } from "@/lib/kiosk/daypart";
import type { WallTheme } from "@/lib/kiosk/appearance";
import { minutesIntoDayInTz } from "@/lib/tz";

/** The sky behind the wall. By day it follows the sun — peach at dawn, clear at noon, gold
 *  toward evening; by night it's the same harbor under the moon — with two slow pools of light
 *  and two long swells along the bottom, so the wall feels like a window instead of a page.
 *  Pure CSS (globals.css), transform + opacity only, slower than a breath. */
export function WallSky({ now, tz, theme }: { now: number; tz: string; theme: WallTheme }) {
  const min = minutesIntoDayInTz(now, tz);
  const part = daypartFor(new Date(2020, 0, 1, Math.floor(min / 60), min % 60));
  return (
    // Keyed by the theme, so nightfall is one veil over the whole wall and not a slow fade behind it.
    <div key={theme} className="wall-sky" data-theme={theme} data-daypart={part} aria-hidden>
      <div className="wall-sky__stars" />
      <div className="wall-sky__sun" />
      <div className="wall-sky__sea" />
      <div className="wall-swell wall-swell--far" />
      <div className="wall-swell wall-swell--near" />
    </div>
  );
}
