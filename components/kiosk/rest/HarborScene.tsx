"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { mixHex, moonPhase, orbAt, paletteAt, type SkyWeather, type Sun } from "@/lib/kiosk/sky";
import { Lighthouse } from "./Lighthouse";

export type SceneBoat = {
  id: string;
  name: string;
  /** How far along their day is, 0–1: the boat sails from the left toward the lighthouse. */
  at: number;
  boat: ReactNode;
};

const CLOUDS = [
  { top: "6%", w: 30, secs: 300, at: -0.12 },
  { top: "19%", w: 21, secs: 380, at: -0.52 },
  { top: "12%", w: 38, secs: 340, at: -0.76 },
  { top: "25%", w: 26, secs: 420, at: -0.3 },
  { top: "2%", w: 44, secs: 440, at: -0.92 },
];
/** How many clouds, how solid, how misty, how grey the day is and how much sun gets through. */
const SKY: Record<SkyWeather, { clouds: number; show: number; mist: number; grey: number; orb: number }> = {
  clear: { clouds: 2, show: 0.45, mist: 0, grey: 0, orb: 1 },
  fair: { clouds: 3, show: 0.7, mist: 0, grey: 0, orb: 1 },
  cloudy: { clouds: 5, show: 0.92, mist: 0.1, grey: 0.42, orb: 0.45 },
  fog: { clouds: 3, show: 0.5, mist: 0.8, grey: 0.5, orb: 0.3 },
  rain: { clouds: 5, show: 0.85, mist: 0.2, grey: 0.6, orb: 0.22 },
  snow: { clouds: 5, show: 0.85, mist: 0.24, grey: 0.52, orb: 0.3 },
};

/** A swell: `periods` crests across a board twice as wide as the screen (so sliding it half its
 *  width brings it back to where it started). */
function swell(periods: number, amp: number): string {
  const half = 2400 / periods / 2;
  let d = `M0 ${amp}`;
  for (let i = 0; i < periods * 2; i++) {
    const x = i * half;
    const y = i % 2 ? amp * 2 : 0;
    d += `C${Math.round(x + half * 0.36)} ${y} ${Math.round(x + half * 0.64)} ${y} ${Math.round(x + half)} ${amp}`;
  }
  return d;
}
const SWELLS = [swell(6, 7), swell(4, 10), swell(4, 13), swell(6, 11)];

/** The harbor at rest — a window onto the same water the kids sail: the real sky of the hour (the
 *  sun or moon where they are, today's weather), the lighthouse, and each kid's own boat as far
 *  along as their day is. Everything drifts by transform or opacity alone, slower than a breath. */
export function HarborScene({
  now,
  min,
  sun,
  weather,
  boats,
  onBoat,
  lamp: lampSet,
  children,
}: {
  now: number;
  /** Minutes into the family's day. */
  min: number;
  sun: Sun;
  weather: SkyWeather;
  boats: SceneBoat[];
  onBoat: (id: string) => void;
  /** Say whether the lighthouse is lit (0–1), whatever the hour (a wall's first run). */
  lamp?: number;
  /** Something afloat up close, behind the two nearest swells (Learn's boat: learn/boat/AtSea.tsx). */
  children?: ReactNode;
}) {
  const clear = paletteAt(min, sun);
  const orb = orbAt(min, sun);
  const sky = SKY[weather];
  // A grey day: every color leans toward the grey of the hour.
  const grey = mixHex("#98a4ae", "#1b2431", clear.dark);
  const dull = (c: string, by = 1) => mixHex(c, grey, sky.grey * by);
  const p = sky.grey
    ? { ...clear, sky: clear.sky.map((c) => dull(c)) as typeof clear.sky, hills: clear.hills.map((c) => dull(c, 0.7)) as typeof clear.hills, sea: clear.sea.map((c) => dull(c, 0.62)) as typeof clear.sea }
    : clear;
  const lamp = lampSet ?? Math.max(0, Math.min(1, (p.dark - 0.18) / 0.45));
  // The sea at this depth: 0 at the horizon, 1 at our feet.
  const sea = (d: number) => (d < 0.4 ? mixHex(p.sea[0], p.sea[1], d / 0.4) : mixHex(p.sea[1], p.sea[2], Math.min(1, (d - 0.4) / 0.6)));
  // Three lanes of water, near to far; the crew takes them in turn.
  const lanes = Math.max(1, Math.min(boats.length, 3));
  const laneOf = (i: number) => i % lanes;
  const depthOf = (lane: number) => (lanes === 1 ? 0.27 : 0.13 + (0.27 * lane) / (lanes - 1));
  // Where each boat is: further along its day is further toward the lighthouse. Boats that are
  // just as far along sail in formation (never on top of each other), and the leaders wait at
  // the island for the rest.
  const x = new Map<string, number>();
  const placed: { lane: number; x: number }[] = [];
  const inOrder = boats.map((b, i) => ({ id: b.id, lane: laneOf(i), i, want: 8 + Math.max(0, Math.min(1, b.at)) * 54 })).sort((a, b) => a.want - b.want || a.i - b.i);
  for (const o of inOrder) {
    let at = o.want;
    // Room for a whole boat in its own lane, a sail's width from the lane beside it, and enough
    // from the far lane that no name sits on another boat's mast (a big family sails as a fleet).
    for (const q of placed) at = Math.max(at, q.x + [12.5, 9, 5.5][Math.min(2, Math.abs(q.lane - o.lane))]);
    placed.push({ lane: o.lane, x: at });
    x.set(o.id, at);
  }
  const over = Math.max(0, ...placed.map((q) => q.x - 74));
  for (const [id, at] of x) x.set(id, Math.round(Math.max(6, at - over) * 10) / 10);
  const crowd = boats.length >= 7 ? 0.86 : boats.length >= 5 ? 0.93 : 1;

  return (
    <div
      className="harbor"
      style={
        {
          "--s0": p.sky[0],
          "--s1": p.sky[1],
          "--s2": p.sky[2],
          "--w0": p.sea[0],
          "--w1": p.sea[1],
          "--w2": p.sea[2],
          "--glow": p.glow,
          "--dark": p.dark.toFixed(3),
          "--mist": Math.min(1, p.mist + sky.mist).toFixed(3),
          "--cloud": (sky.show * (1 - p.dark * 0.7)).toFixed(3),
          "--orb": sky.orb,
          "--across": orb.across.toFixed(4),
          "--up": orb.up.toFixed(4),
        } as CSSProperties
      }
    >
      <div className="harbor__stars">
        <span />
      </div>
      {/* Keyed, so the moon rises where the moon rises (it doesn't slide over from where the sun set). */}
      <div key={orb.body} className="harbor__orb">
        <span className="harbor__halo" />
        {orb.body === "sun" ? <span className="harbor__sun" /> : <Moon phase={moonPhase(now)} />}
      </div>
      {CLOUDS.slice(0, sky.clouds).map((c, i) => (
        <span key={i} className="harbor__cloud" style={{ top: c.top, width: `${c.w}vmax`, animationDuration: `${c.secs}s`, animationDelay: `${c.secs * c.at}s`, "--at": -c.at } as CSSProperties}>
          <Cloud flip={i % 2 === 1} />
        </span>
      ))}
      <svg className="harbor__hills harbor__hills--far" viewBox="0 0 1600 220" preserveAspectRatio="none" aria-hidden>
        <path d="M0 150C120 120 220 84 340 96c92 9 142 44 232 36C690 121 760 56 880 62c100 5 160 66 260 64 110-2 180-40 280-36 80 3 140 24 180 34v96H0Z" fill={p.hills[0]} />
      </svg>
      <svg className="harbor__hills harbor__hills--mid" viewBox="0 0 1600 220" preserveAspectRatio="none" aria-hidden>
        <path d="M0 150c90-30 190-36 290-16 104 21 176 56 290 50 122-6 222-34 340-28 140 7 212 38 340 32 142-7 240-36 340-28v60H0Z" fill={p.hills[1]} />
      </svg>
      <div className="harbor__sea" />
      <div className="harbor__mist" />
      <Wave n={0} depth={0.02} a={sea(0.02)} b={sea(0.4)} secs={130} />
      <div className="harbor__shine" aria-hidden>
        {[24, 19, 15, 11].map((w, i) => (
          <span key={w} style={{ top: `${i * 1.5}cqh`, width: `${w}vmin`, marginLeft: `${-w / 2}vmin`, animationDelay: `${i * -1.4}s` }} />
        ))}
      </div>
      <Lighthouse dark={p.dark} lamp={lamp} glow={p.glow} />
      <Wave n={1} depth={0.1} a={sea(0.1)} b={sea(0.5)} secs={104} back />
      {Array.from({ length: lanes }, (_, lane) => {
        const depth = depthOf(lane);
        const crew = boats.filter((_, i) => laneOf(i) === lane);
        return (
          <div key={lane} className="harbor__lane" style={{ "--depth": depth } as CSSProperties}>
            {crew.map((b, k) => (
              <button key={b.id} type="button" className="harbor__boat" style={{ left: `${x.get(b.id)}%`, "--scale": (0.72 + depth * 0.66) * crowd } as CSSProperties} onClick={() => onBoat(b.id)} aria-label={`Open ${b.name}'s day`}>
                <span className="harbor__bob" style={{ animationDelay: `${(lane * 2 + k) * -1.9}s` }}>
                  <span className="harbor__hull">{b.boat}</span>
                </span>
              </button>
            ))}
            <Wave n={2 + lane} depth={null} a={sea(depth)} b={sea(depth + 0.45)} secs={92 - lane * 11} back={lane % 2 === 0} />
          </div>
        );
      })}
      {/* Whose boat is whose: over every boat, so no sail hides a name. */}
      {boats.map((b, i) => (
        <span key={b.id} className="harbor__name" style={{ left: `${x.get(b.id)}%`, "--depth": depthOf(laneOf(i)) } as CSSProperties}>
          {b.name}
        </span>
      ))}
      {children && <div className="harbor__near">{children}</div>}
      <Wave n={7} depth={0.64} a={sea(0.64)} b={sea(1)} secs={58} back={lanes % 2 === 0} />
      <Wave n={8} depth={0.86} a={sea(0.86)} b={p.sea[2]} secs={44} back={lanes % 2 === 1} />
      {weather === "rain" && (
        <div className="harbor__rain">
          <span />
        </div>
      )}
      {weather === "snow" && (
        <div className="harbor__snow">
          <span />
          <span />
        </div>
      )}
    </div>
  );
}

/** One long swell and the water under it. In a lane (`depth` null) it sits on the lane's own line. */
function Wave({ n, depth, a, b, secs, back = false }: { n: number; depth: number | null; a: string; b: string; secs: number; back?: boolean }) {
  const d = SWELLS[n % SWELLS.length];
  // Its own id: a second harbor on the page (a boat in the Shipyard, under the resting wall) has other colors.
  const id = `harbor-w${useId().replace(/\W/g, "")}`;
  return (
    <svg
      className="harbor__wave"
      viewBox="0 0 2400 240"
      preserveAspectRatio="none"
      aria-hidden
      style={{ ...(depth === null ? null : { "--depth": depth }), animationDuration: `${secs}s`, animationDirection: back ? "reverse" : "normal" } as CSSProperties}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <path d={`${d}V240H0Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke="#fff" strokeOpacity="0.17" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Cloud({ flip }: { flip: boolean }) {
  return (
    <svg viewBox="0 0 320 110" aria-hidden style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M20 98C0 98 0 70 24 67c0-24 34-32 52-17 10-32 64-38 82-8 20-16 60-8 64 17 26-8 48 6 46 21 24-2 36 18 16 18Z" />
    </svg>
  );
}

/** The moon, the shape it really is tonight. */
function Moon({ phase }: { phase: number }) {
  const r = 44;
  const k = Math.cos(2 * Math.PI * phase); // 1 new … -1 full
  const rx = Math.round(Math.abs(k) * r * 100) / 100;
  const lit = `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx} ${r} 0 0 ${k > 0 ? 0 : 1} 0 ${-r}Z`;
  const id = `harbor-moon${useId().replace(/\W/g, "")}`;
  return (
    <svg className="harbor__moon" viewBox="-50 -50 100 100" aria-hidden>
      <defs>
        <clipPath id={id}>
          <path d={lit} />
        </clipPath>
      </defs>
      {/* Waxing, the right side is lit; waning, the left. */}
      <g transform={phase < 0.5 ? undefined : "scale(-1 1)"}>
        <circle r={r} fill="#dfe9ff" opacity="0.1" />
        <path d={lit} fill="#faf0d7" />
        <g clipPath={`url(#${id})`} fill="#c9b894" opacity="0.3">
          <circle cx="14" cy="-14" r="10" />
          <circle cx="26" cy="10" r="7" />
          <circle cx="4" cy="18" r="8" />
          <circle cx="-16" cy="-4" r="9" />
          <circle cx="-10" cy="26" r="5" />
        </g>
      </g>
    </svg>
  );
}
