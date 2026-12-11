"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Daypart } from "@/lib/kiosk/daypart";

/** The Voyage — a routine as a trip home. A window onto the harbor at the top of a kid's card:
 *  the sky of the hour, hills, three slow swells, and the kid's own boat, which sails one buoy
 *  closer to the lighthouse with every step they finish (whichever order they do them in). The
 *  sea runs on down into the card, so the step they're on sits in calm, deep water.
 *
 *  Drawn on a 1120×270 board. Everything that moves by itself moves by transform or opacity
 *  alone, slower than a breath. Positions in CSS use `--u`: one unit of the board. */

const W = 1120;
const H = 270;
const START = 118;
const DOCK = 872;

type Sky = {
  sky: [string, string];
  /** At the horizon · under the boat · deep (the card takes this on down). */
  sea: [string, string, string];
  hills: [string, string];
  body: "sun" | "moon";
  x: number;
  y: number;
  core: string;
  glow: string;
  /** How strongly the light spreads. */
  halo: number;
  clouds: number;
  stars: number;
};
const SKIES: Record<Daypart, Sky> = {
  dawn: { sky: ["#3a4a74", "#eeb08f"], sea: ["#8b8798", "#456b80", "#122b3c"], hills: ["#8a7389", "#5e5f7d"], body: "sun", x: 560, y: 122, core: "#fff0d6", glow: "#ffbd8a", halo: 0.75, clouds: 0.22, stars: 0 },
  morning: { sky: ["#2a6b95", "#bfe0df"], sea: ["#7cb9c5", "#2f7a90", "#10344a"], hills: ["#86b4bf", "#4f8c9d"], body: "sun", x: 590, y: 72, core: "#fffaf0", glow: "#fff0c4", halo: 0.7, clouds: 0.34, stars: 0 },
  midday: { sky: ["#2a78a8", "#c4e5e8"], sea: ["#74bccc", "#2b7892", "#103449"], hills: ["#8abac4", "#5699a8"], body: "sun", x: 560, y: 56, core: "#fffdf6", glow: "#fff3cf", halo: 0.6, clouds: 0.4, stars: 0 },
  afternoon: { sky: ["#2f7097", "#dfe3c9"], sea: ["#86b5b4", "#317386", "#113241"], hills: ["#94b3a8", "#628f92"], body: "sun", x: 690, y: 84, core: "#fff6df", glow: "#ffe0a3", halo: 0.75, clouds: 0.3, stars: 0 },
  golden: { sky: ["#4a416e", "#f5b079"], sea: ["#c48f7d", "#5c5f7a", "#182839"], hills: ["#a1707a", "#6a5471"], body: "sun", x: 700, y: 122, core: "#ffe9b8", glow: "#ffab66", halo: 0.85, clouds: 0.2, stars: 0 },
  dusk: { sky: ["#24264a", "#96718f"], sea: ["#6f6788", "#384564", "#131f33"], hills: ["#67567a", "#484369"], body: "moon", x: 580, y: 78, core: "#fdf3da", glow: "#d9c6ff", halo: 0.55, clouds: 0.1, stars: 14 },
  night: { sky: ["#0d1731", "#2d4a72"], sea: ["#34557a", "#1d3d5e", "#0c1d30"], hills: ["#26406a", "#1b2f52"], body: "moon", x: 560, y: 74, core: "#fdf3da", glow: "#cfe0ff", halo: 0.5, clouds: 0, stars: 24 },
};

// Fixed (never random), so the picture is the same on every screen.
const STARS = Array.from({ length: 24 }, (_, i) => ({ x: ((i * 197 + 61) % 1080) + 20, y: ((i * 47 + 13) % 112) + 8, r: 0.8 + ((i * 7) % 5) * 0.22 }));

/** The color of the deep water at the bottom of the scene — the card it sits on carries it down. */
export function voyageSea(d: Daypart): string {
  return SKIES[d].sea[2];
}

export function Voyage({
  total,
  done,
  tone,
  daypart,
  uid,
  still = false,
  title,
  boat,
}: {
  total: number;
  done: number;
  /** The kid's color. */
  tone: string;
  daypart: Daypart;
  uid: string;
  /** This kid has movement turned off. */
  still?: boolean;
  /** Written on the sky, top left. */
  title?: ReactNode;
  /** The kid's own boat from Learn, once it has loaded (a little sailboat waits in for it). */
  boat?: ReactNode;
}) {
  const s = SKIES[daypart];
  const home = total > 0 && done >= total;
  const at = (n: number) => START + ((DOCK - START) * n) / Math.max(1, total);
  const boatX = at(Math.min(done, total));
  const along = total > 0 ? done / total : 0;

  // The lamp flares once, when the last step brings the boat home (not when it opened that way).
  const wasHome = useRef(home);
  const [flare, setFlare] = useState(0);
  useEffect(() => {
    if (home && !wasHome.current) setFlare((k) => k + 1);
    wasHome.current = home;
  }, [home]);

  const id = (n: string) => `vg-${n}-${uid}`;
  const url = (n: string) => `url(#${id(n)})`;
  const rock = `color-mix(in srgb, ${s.hills[1]} 46%, #0b1b29)`;
  const dark = s.body === "moon";

  return (
    <div
      className="vg"
      data-still={still || undefined}
      data-home={home || undefined}
      style={{ "--tone": tone, "--sky-a": s.sky[0], "--sky-b": s.sky[1], "--sea-a": s.sea[0], "--sea-b": s.sea[1], "--sea-c": s.sea[2], "--glow": s.glow } as CSSProperties}
    >
      {/* Sky, sun or moon, clouds, far hills */}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="vg-layer" aria-hidden>
        <defs>
          <radialGradient id={id("halo")}>
            <stop offset="0" stopColor={s.glow} stopOpacity="0.95" />
            <stop offset="0.2" stopColor={s.glow} stopOpacity="0.5" />
            <stop offset="0.55" stopColor={s.glow} stopOpacity="0.14" />
            <stop offset="1" stopColor={s.glow} stopOpacity="0" />
          </radialGradient>
        </defs>
        {STARS.slice(0, s.stars).map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#e8f0ff" opacity={0.35 + (i % 4) * 0.14} className={i % 3 === 0 ? "vg-star" : undefined} style={{ animationDelay: `${(i % 5) * -1.7}s` }} />
        ))}
        <circle cx={s.x} cy={s.y} r="190" fill={url("halo")} opacity={s.halo} className="vg-halo" />
        <circle cx={s.x} cy={s.y} r="27" fill={s.core} />
        {dark && (
          <g fill="#b9a98a" opacity="0.28">
            <circle cx={s.x - 8} cy={s.y - 6} r="6" />
            <circle cx={s.x + 9} cy={s.y + 5} r="4.4" />
            <circle cx={s.x - 3} cy={s.y + 12} r="3" />
          </g>
        )}
        {s.clouds > 0 && (
          <g fill="#fff" opacity={s.clouds}>
            <g className="vg-cloud">
              <path d="M392 74c0-11 10-18 20-16 4-11 17-17 29-12 7-9 24-10 32 1 11-4 24 3 25 14 8 1 13 6 13 13z" />
            </g>
            <g className="vg-cloud vg-cloud--b">
              <path d="M772 52c0-8 8-14 16-12 4-8 14-12 23-8 6-7 18-7 24 1 9-3 18 2 19 10 6 1 10 4 10 9z" opacity="0.8" />
            </g>
          </g>
        )}
        <path d="M60 156C200 128 330 112 470 128 590 142 690 138 800 124c110-13 220-6 330 12v22H60z" fill={s.hills[0]} opacity="0.62" />
        <path d="M-10 158C60 118 150 104 236 128c62 18 120 4 196 12 66 7 108 14 176 18z" fill={s.hills[1]} opacity="0.85" />
      </svg>

      <div className="vg-water" />
      <div className="vg-wave vg-wave--far" />
      <div className="vg-wave vg-wave--mid" />

      {/* Light on the water, the way home, the island */}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="vg-layer" aria-hidden>
        <defs>
          <radialGradient id={id("buoy")}>
            <stop offset="0" stopColor={`color-mix(in srgb, ${tone} 70%, #fff)`} stopOpacity="0.85" />
            <stop offset="1" stopColor={tone} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={id("lamp")}>
            <stop offset="0" stopColor="#fff3c9" stopOpacity="1" />
            <stop offset="0.35" stopColor="#ffd98a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffcf70" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id("beam")} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stopColor="#ffeebb" stopOpacity="0.75" />
            <stop offset="1" stopColor="#ffe29a" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id("tower")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fbf8f1" />
            <stop offset="0.55" stopColor="#ece6da" />
            <stop offset="1" stopColor="#bdb9b4" />
          </linearGradient>
          <linearGradient id={id("band")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#e0705c" />
            <stop offset="1" stopColor="#a8463c" />
          </linearGradient>
        </defs>

        <g fill={s.glow}>
          {[62, 50, 42, 30, 22].map((w, i) => (
            <ellipse key={w} cx={s.x + (i % 2 ? 5 : -5)} cy={162 + i * 9} rx={w / 1.6} ry="1.9" className="vg-glint" style={{ animationDelay: `${i * -1.3}s` }} />
          ))}
        </g>

        {/* The beam sweeps once there's some light to it */}
        <g className="vg-beam" style={{ opacity: home ? 0.85 : along * 0.3 }}>
          <g className="vg-sweep">
            <path d="M1030 82 560 18v128l470-54z" fill={url("beam")} />
          </g>
        </g>

        {/* The island: home */}
        <path d="M900 214c14-20 34-36 62-42 34-8 88-10 122 0 18 5 30 12 40 20v34H900z" fill={rock} />
        <path d="M930 184c22-13 60-18 100-18 34 0 66 4 86 14-30-5-60-8-92-8-34 0-64 4-94 12z" fill={s.hills[1]} opacity="0.9" />
        <g fill={rock}>
          <path d="m1078 170 9-30 9 30z" />
          <path d="m1092 173 7-23 7 23z" />
          <path d="m946 178 6-20 6 20z" />
        </g>
        <path d="M968 172v-21h34v21z" fill="#efe8da" />
        <path d="M968 172v-21h9v21z" fill="#fff" opacity="0.35" />
        <path d="m962 153 23-17 23 17z" fill="#9c4a40" />
        <rect x="994" y="136" width="5" height="11" fill="#7c3b34" />
        <rect x="981" y="156" width="9" height="9" rx="1.5" fill={home || dark ? "#ffd98a" : "#54697c"} style={{ transition: "fill 1.6s var(--ease-tide)" }} />
        <path d="M1014 170 1020 98h20l6 72z" fill={url("tower")} />
        <path d="m1016 152 1.2-15h25.6l1.2 15zM1018.600 122l1.100-13h20.600l1.100 13z" fill={url("band")} />
        <rect x="1026" y="156" width="8" height="14" rx="4" fill="#4a4038" />
        <rect x="1015" y="93" width="30" height="5" rx="2.5" fill="#35445a" />
        <rect x="1021" y="78" width="18" height="15" rx="2" fill={home ? "#fff0bd" : "#2b3d55"} style={{ transition: "fill 1.6s var(--ease-tide)" }} />
        <path d="M1027 78v15M1033 78v15" stroke="#35445a" strokeWidth="1.4" />
        <path d="M1017 79q13-19 26 0z" fill="#b24a3e" />
        <circle cx="1030" cy="67" r="2.4" fill="#b24a3e" />
        <circle cx="1030" cy="86" r="74" fill={url("lamp")} style={{ opacity: home ? 1 : 0.18 + along * 0.4, transition: "opacity 2s var(--ease-tide)" }} />
        <circle cx="1030" cy="86" r="4" fill="#ffe7a8" />
        {flare > 0 && !still && <circle key={flare} cx="1030" cy="86" r="90" fill={url("lamp")} className="vg-flare" />}

        {/* The way there: a buoy for every step, lit as each one's done */}
        <path d={`M${START} 197H${DOCK}`} stroke="#fff" strokeOpacity="0.3" strokeWidth="3" strokeDasharray="0.1 13" strokeLinecap="round" />
        <g style={{ transformOrigin: `${START}px 0`, transform: `scaleX(${Math.max(0.0001, (boatX - START) / (DOCK - START))})` }} className="vg-glide">
          <path d={`M${START} 197H${DOCK}`} stroke={tone} strokeOpacity="0.28" strokeWidth="11" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={`M${START} 197H${DOCK}`} stroke={`color-mix(in srgb, ${tone} 76%, #fff)`} strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
        {Array.from({ length: total + 1 }, (_, i) => {
          const lit = i < done || (home && i <= done);
          return (
            <g key={i} transform={`translate(${at(i)} 197)`}>
              <g className="vg-buoy" style={{ animationDelay: `${(i % 4) * -1.6}s` }}>
                <circle r="24" fill={url("buoy")} style={{ opacity: lit ? 1 : 0, transition: "opacity 1.4s var(--ease-tide)" }} />
                <circle r={lit ? 7.5 : 5} fill={lit ? `color-mix(in srgb, ${tone} 46%, #fff)` : "rgba(255,255,255,.36)"} style={{ transition: "r 700ms var(--ease-tide), fill 1s var(--ease-tide)" }} />
              </g>
            </g>
          );
        })}
      </svg>

      <div className="vg-boat vg-glide" style={{ transform: `translate3d(calc(${Math.round(boatX * 10) / 10} * var(--u)), 0, 0)` }}>
        <div className="vg-bob">
          <div className="vg-hull" style={{ opacity: boat ? 0 : 1 }}>
            <LittleBoat tone={tone} uid={uid} />
          </div>
          {boat && <div className="vg-hull tide-fade">{boat}</div>}
        </div>
      </div>

      <div className="vg-wave vg-wave--near" />
      <div className="vg-shade" />
      {title && <div className="vg-title">{title}</div>}
    </div>
  );
}

/** A plain little sailboat in the kid's color (until their own boat has loaded). */
export function LittleBoat({ tone, uid }: { tone: string; uid: string }) {
  return (
    <svg viewBox="0 0 140 140" aria-hidden>
      <defs>
        <linearGradient id={`lb-h-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`color-mix(in srgb, ${tone} 78%, #fff)`} />
          <stop offset="1" stopColor={`color-mix(in srgb, ${tone} 82%, #000)`} />
        </linearGradient>
      </defs>
      <path d="M66 96V22" stroke="#7a5230" strokeWidth="5" strokeLinecap="round" />
      <path d="M71 30q34 22 38 60H71z" fill="#fff" className="lb-sail" />
      <path d="M61 40Q34 62 30 90h31z" fill="#fff" opacity="0.82" className="lb-sail" />
      <path d="M20 98h102q-4 24-26 30H46Q26 122 20 98z" fill={`url(#lb-h-${uid})`} />
      <path d="M22 102h98" stroke="#fff" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
