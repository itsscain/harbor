"use client";

import { useId, type CSSProperties } from "react";

/** The calm place: the harbor late at night. A lantern floats on the water, and the tide comes
 *  in and goes out — slowly, over `secs` — so a kid can breathe along with it. Nothing here asks
 *  for anything. Only transforms and opacity move, so it stays perfectly smooth. */
export function CalmSea({
  level,
  secs = 3,
  light = 0.55,
  lantern = true,
  dawn = false,
  still = false,
}: {
  /** Where the tide is: 0 all the way out, 1 all the way in. */
  level: number;
  /** How long it takes to get there. */
  secs?: number;
  /** How brightly the lantern glows, 0–1. */
  light?: number;
  lantern?: boolean;
  /** The sun coming up: a fresh start. */
  dawn?: boolean;
  still?: boolean;
}) {
  return (
    <div
      className="calm-sea"
      aria-hidden
      data-dawn={dawn || undefined}
      data-still={still || undefined}
      style={{ "--level": still ? 0.5 : level, "--secs": still ? "0s" : `${secs}s`, "--light": light } as CSSProperties}
    >
      <span className="calm-sea__dawn" />
      <span className="calm-sea__stars" />
      <span className="calm-sea__moon" />
      <div className="calm-sea__tide">
        <span className="calm-sea__wave calm-sea__wave--far" />
        <div className="calm-sea__lantern" data-off={!lantern || undefined}>
          <span className="calm-sea__glow" />
          <span className="calm-sea__bob">
            <Lantern />
          </span>
        </div>
        <span className="calm-sea__wave calm-sea__wave--near" />
        <span className="calm-sea__shine" data-off={!lantern || undefined} />
      </div>
    </div>
  );
}

/** A little harbor lantern on a float. */
function Lantern() {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 150" className="h-full w-full overflow-visible">
      <defs>
        <radialGradient id={`${id}g`} cx=".5" cy=".6" r=".66">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset=".4" stopColor="#ffe0a0" />
          <stop offset="1" stopColor="#f0a552" />
        </radialGradient>
        <linearGradient id={`${id}m`} x1="0" x2="1">
          <stop offset="0" stopColor="#5a6f8f" />
          <stop offset="1" stopColor="#33435f" />
        </linearGradient>
      </defs>
      <path d="M46 24C46 4 74 4 74 24" fill="none" stroke="#43546f" strokeWidth="5" strokeLinecap="round" />
      <path d="M32 38C36 22 48 18 60 18s24 4 28 20Z" fill={`url(#${id}m)`} />
      <rect x="28" y="36" width="64" height="9" rx="4.5" fill={`url(#${id}m)`} />
      <path d="M36 45H84C93 66 93 86 84 106H36C27 86 27 66 36 45Z" fill={`url(#${id}g)`} />
      <path d="M60 45V106M46 45C40 66 40 86 46 106M74 45C80 66 80 86 74 106" fill="none" stroke="#a86a2c" strokeOpacity=".24" strokeWidth="2.5" />
      <path className="calm-sea__flame" d="M60 58C67 68 70 76 70 83a10 10 0 0 1-20 0c0-7 3-15 10-25Z" fill="#fffdf4" />
      <rect x="28" y="104" width="64" height="10" rx="5" fill={`url(#${id}m)`} />
      <path d="M14 114H106C104 130 88 138 60 138S16 130 14 114Z" fill="#2c3b54" />
      <path d="M14 114H106C105 119 104 121 102 123H18C16 121 15 119 14 114Z" fill="#3f5271" />
    </svg>
  );
}
