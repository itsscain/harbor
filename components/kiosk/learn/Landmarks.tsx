"use client";

import { useId, type ReactNode } from "react";
import type { SubjectId } from "@/lib/learn/types";

// The land on the horizon behind a lesson: two small places per subject, one at each side, so a
// child knows which water they're in. Night silhouettes in two tones with a window or two lit:
// quiet enough to sit behind a question. Each side is its own drawing, pinned to its edge, so
// nothing is cut off on a narrower wall.

/** The tones everything here is drawn in: the body, its lit side, its shaded side, a deep opening. */
const BODY = "#193453";
const LIT = "#224469";
const PALE = "#2e5582";
const SHADE = "#142a45";
const DEEP = "#0a1627";
const LAMP = "#ffd98a";
const SCREEN = "#86dcff";

/** A lit window (or a lamp): the light and its soft edge. */
function Glow({ x, y, r, id }: { x: number; y: number; r: number; id: string }) {
  return <circle cx={x} cy={y} r={r} fill={`url(#${id})`} />;
}
const win = (x: number, y: number, w = 7, h = 9, fill = LAMP) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={Math.min(w, h) * 0.22} fill={fill} opacity="0.72" />;
const arch = (x: number, y: number, w = 9, h = 16, fill = LAMP) => <path key={`${x}-${y}`} d={`M${x} ${y + h} V${y + w / 2} a${w / 2} ${w / 2} 0 0 1 ${w} 0 V${y + h} Z`} fill={fill} opacity="0.72" />;
/** The ground a place stands on: flat on top, sloping into the sea at both ends (the swell covers its
 *  foot). Drawn after a building it hides the building's base; drawn before, things sit on it. */
const ground = (a: number, b: number, top = 124) => <path d={`M${a} 170 C${a + 14} ${top + 8} ${a + 26} ${top} ${a + 46} ${top} H${b - 46} C${b - 26} ${top} ${b - 14} ${top + 8} ${b} 170 Z`} fill={SHADE} />;

/** A house: walls, a gabled roof with a little overhang, lit windows. */
function House({ x, y, w, h = 160 - y, roof = 26, windows = [], door }: { x: number; y: number; w: number; h?: number; roof?: number; windows?: [number, number][]; door?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={BODY} />
      <path d={`M${x - 6} ${y + 2} L${x + w / 2} ${y - roof} L${x + w + 6} ${y + 2} Z`} fill={LIT} />
      {windows.map(([wx, wy]) => win(x + wx, y + wy))}
      {door !== undefined && <rect x={x + door} y={y + 26} width="10" height="22" rx="2" fill={DEEP} />}
    </g>
  );
}

type Side = "left" | "right";
const PLACES: Record<SubjectId, Record<Side, (glow: string, beam: string) => ReactNode>> = {
  // A storybook castle, and books stacked up out of the sea.
  reading: {
    left: (glow) => (
      <>
        <rect x="92" y="62" width="84" height="98" fill={BODY} />
        <path d="M92 64 V50 H102 V57 H110 V50 H120 V57 H129 V50 H139 V57 H148 V50 H158 V57 H166 V50 H176 V64 Z" fill={BODY} />
        <rect x="74" y="46" width="28" height="114" fill={LIT} />
        <path d="M69 48 L88 16 L107 48 Z" fill={PALE} />
        <rect x="166" y="32" width="30" height="128" fill={LIT} />
        <path d="M161 34 L181 0 L201 34 Z" fill={PALE} />
        <path d="M88 17 V3 L101 7.5 L88 12 Z" fill={PALE} />
        <path d="M122 128 V104 a12 12 0 0 1 24 0 V128 Z" fill={DEEP} />
        <Glow x={181} y={60} r={22} id={glow} />
        {arch(177, 51, 8, 15)}
        {arch(84.5, 64, 7, 13)}
        {win(112, 78, 6, 9)}
        {win(150, 78, 6, 9)}
        {ground(18, 252, 126)}
      </>
    ),
    right: (glow) => (
      <>
        {ground(10, 254, 125)}
        {/* Three books, spines to the left, page edges to the right. */}
        <rect x="56" y="98" width="152" height="28" rx="7" fill={BODY} />
        <path d="M80 103 H208 V121 H80 Z" fill={PALE} opacity="0.75" />
        <rect x="74" y="72" width="126" height="27" rx="7" fill={LIT} />
        <path d="M96 77 H200 V94 H96 Z" fill={PALE} opacity="0.55" />
        <rect x="62" y="46" width="118" height="27" rx="7" fill={BODY} />
        <path d="M84 51 H180 V68 H84 Z" fill={PALE} opacity="0.75" />
        {/* One left open on top, with a reading lamp's worth of light. */}
        <Glow x={124} y={24} r={34} id={glow} />
        <path d="M124 46 Q102 34 78 40 V13 Q102 7 124 20 Q146 7 170 13 V40 Q146 34 124 46 Z" fill={PALE} />
        <path d="M124 20 V46" stroke={BODY} strokeWidth="2.5" />
        <path d="M88 21 Q102 18 114 24 M88 29 Q102 26 114 32 M160 21 Q146 18 134 24 M160 29 Q146 26 134 32" stroke={BODY} strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </>
    ),
  },
  // Mountains that are pyramids; a ball and a block the size of houses.
  math: {
    left: () => (
      <>
        <path d="M8 160 L104 26 L104 160 Z" fill={LIT} />
        <path d="M104 26 L200 160 H104 Z" fill={BODY} />
        <path d="M104 26 L86 51 L95 48 L104 58 Z" fill={PALE} />
        <path d="M104 26 L122 51 L113 48 L104 58 Z" fill={LIT} />
        <path d="M146 160 L204 76 L204 160 Z" fill={BODY} />
        <path d="M204 76 L262 160 H204 Z" fill={SHADE} />
      </>
    ),
    right: () => (
      <>
        {ground(0, 264, 122)}
        <circle cx="88" cy="82" r="45" fill={BODY} />
        <path d="M88 37 a45 45 0 0 0 -39 67.5 a51 51 0 0 1 62.5 -60.7 a45 45 0 0 0 -23.5 -6.8 Z" fill={LIT} />
        <path d="M144 74 L188 57 L232 74 L188 91 Z" fill={PALE} />
        <path d="M144 74 L188 91 V143 L144 126 Z" fill={LIT} />
        <path d="M232 74 L188 91 V143 L232 126 Z" fill={BODY} />
      </>
    ),
  },
  // The robot dock: a crane lifting a block into place, and the robot it's all for.
  code: {
    left: (glow) => (
      <>
        <rect x="12" y="122" width="236" height="38" rx="4" fill={SHADE} />
        <path d="M82 6 L54 26 M82 6 L196 26" stroke={BODY} strokeWidth="3" strokeLinecap="round" />
        <rect x="76" y="8" width="13" height="118" fill={LIT} />
        <path d="M76 62 L89 76 M76 82 L89 96 M76 102 L89 116" stroke={BODY} strokeWidth="2.6" />
        <rect x="36" y="25" width="190" height="9" rx="2" fill={LIT} />
        <rect x="32" y="25" width="26" height="24" rx="3" fill={BODY} />
        <rect x="70" y="36" width="30" height="22" rx="4" fill={PALE} />
        <Glow x={90} y={47} r={16} id={glow} />
        {win(84, 41, 11, 10)}
        <path d="M188 34 V64" stroke={LIT} strokeWidth="3" />
        {/* The block: a notch on top, a tab below, like the ones a kid builds with. */}
        <path d="M166 64 h10 q2 5 7 5 t7 -5 h20 q5 0 5 5 v19 q0 5 -5 5 h-20 q-2 5 -7 5 t-7 -5 h-10 q-5 0 -5 -5 v-19 q0 -5 5 -5 Z" fill={PALE} />
        <rect x="138" y="102" width="46" height="21" rx="5" fill={BODY} />
        <rect x="188" y="102" width="46" height="21" rx="5" fill={LIT} />
      </>
    ),
    right: (glow) => (
      <>
        <rect x="88" y="96" width="92" height="64" rx="18" fill={BODY} />
        <rect x="70" y="100" width="14" height="40" rx="7" fill={LIT} />
        <rect x="184" y="100" width="14" height="40" rx="7" fill={LIT} />
        <rect x="124" y="84" width="20" height="16" fill={SHADE} />
        <rect x="90" y="34" width="88" height="54" rx="19" fill={LIT} />
        <rect x="101" y="46" width="66" height="30" rx="13" fill={DEEP} />
        <path d="M134 34 V18" stroke={LIT} strokeWidth="4" />
        <Glow x={134} y={13} r={20} id={glow} />
        <circle cx="134" cy="13" r="5.5" fill={LAMP} opacity="0.8" />
        <rect x="114" y="54" width="10" height="13" rx="5" fill={SCREEN} opacity="0.75" />
        <rect x="144" y="54" width="10" height="13" rx="5" fill={SCREEN} opacity="0.75" />
        {ground(26, 242, 130)}
      </>
    ),
  },
  // A volcano breathing, and an observatory with a rocket waiting beside it.
  science: {
    left: (glow) => (
      <>
        <circle cx="140" cy="22" r="13" fill={LIT} opacity="0.5" />
        <circle cx="160" cy="4" r="18" fill={LIT} opacity="0.34" />
        <circle cx="132" cy="4" r="9" fill={LIT} opacity="0.4" />
        <Glow x={128} y={44} r={34} id={glow} />
        <path d="M6 160 Q70 118 102 48 Q105 42 112 42 H146 Q152 42 155 48 Q186 118 256 160 Z" fill={BODY} />
        <path d="M102 48 Q105 42 112 42 H128 Q118 108 84 160 H6 Q70 118 102 48 Z" fill={LIT} />
        <ellipse cx="129" cy="43.5" rx="20" ry="4.5" fill="#ff9a62" opacity="0.62" />
        <path d="M124 45 Q120 60 126 70 Q130 60 133 84 Q140 62 137 45 Z" fill="#ff9a62" opacity="0.36" />
      </>
    ),
    right: (glow) => (
      <>
        {ground(2, 260)}
        <rect x="48" y="80" width="100" height="46" rx="3" fill={BODY} />
        <path d="M44 82 A54 54 0 0 1 152 82 Z" fill={LIT} />
        <Glow x={112} y={52} r={34} id={glow} />
        <path d="M104 29 Q118 32 128 40 L110 82 H88 Z" fill={LAMP} opacity="0.5" />
        <path d="M100 66 L137 22 L152 34 L115 78 Z" fill={PALE} />
        <path d="M135 20 L156 37 L151 43 L130 26 Z" fill={LIT} />
        {win(60, 96, 8, 11)}
        {win(128, 96, 8, 11)}
        <path d="M182 126 V60 Q196 18 210 60 V126 Z" fill={LIT} />
        <path d="M182 92 L168 126 H182 Z M210 92 L224 126 H210 Z" fill={BODY} />
        <circle cx="196" cy="66" r="6" fill={DEEP} />
        <path d="M182 106 H210 V114 H182 Z" fill={PALE} />
      </>
    ),
  },
  // A bandstand with its lanterns lit, and a concert hall of sails.
  music: {
    left: (glow) => (
      <>
        {ground(8, 260)}
        <path d="M134 32 V18" stroke={LIT} strokeWidth="3.5" />
        <circle cx="134" cy="16" r="4.5" fill={LIT} />
        <path d="M74 64 Q108 30 134 30 Q160 30 194 64 Z" fill={LIT} />
        <path d="M134 30 Q124 44 120 64 H148 Q144 44 134 30 Z" fill={PALE} opacity="0.6" />
        <rect x="68" y="62" width="132" height="8" rx="4" fill={PALE} />
        {[78, 106, 157, 185].map((x) => (
          <rect key={x} x={x} y="69" width="5.5" height="46" fill={BODY} />
        ))}
        <rect x="66" y="108" width="136" height="9" rx="2" fill={LIT} />
        <rect x="56" y="116" width="156" height="10" rx="2" fill={BODY} />
        <Glow x={134} y={82} r={30} id={glow} />
        {[95, 134, 173].map((x) => (
          <g key={x}>
            <path d={`M${x} 69 V75`} stroke={BODY} strokeWidth="2" />
            <circle cx={x} cy="79" r="4.2" fill={LAMP} opacity="0.78" />
          </g>
        ))}
      </>
    ),
    right: (glow) => (
      <>
        {(
          [
            [30, 118, 74, 56, 84],
            [76, 118, 132, 26, 138],
            [130, 118, 186, 46, 192],
            [184, 118, 226, 76, 232],
          ] as const
        ).map(([x0, y, xTip, yTip, x1]) => (
          <g key={x0}>
            <path d={`M${x0} ${y} Q${x0 + 8} ${yTip + 18} ${xTip} ${yTip} Q${xTip - 10} ${(y + yTip) / 2} ${x1} ${y} Z`} fill={LIT} />
            <path d={`M${x0 + (x1 - x0) * 0.52} ${y} Q${x0 + (x1 - x0) * 0.5} ${yTip + 30} ${xTip} ${yTip} Q${xTip - 10} ${(y + yTip) / 2} ${x1} ${y} Z`} fill={PALE} opacity="0.6" />
          </g>
        ))}
        <rect x="18" y="116" width="226" height="54" rx="3" fill={BODY} />
        <rect x="10" y="132" width="242" height="38" rx="4" fill={SHADE} />
        <Glow x={132} y={122} r={40} id={glow} />
        {[34, 58, 82, 106, 130, 154, 178, 202, 224].map((x) => win(x, 120, 9, 5))}
      </>
    ),
  },
  // A harbor village: people live here, and somebody is home.
  manners: {
    left: (glow) => (
      <>
        <rect x="136" y="26" width="10" height="26" fill={BODY} />
        <House x={94} y={62} w={54} roof={32} windows={[[10, 14], [36, 14], [10, 38]]} door={32} />
        <House x={34} y={84} w={56} roof={26} windows={[[9, 13], [38, 13]]} />
        <House x={152} y={88} w={64} roof={28} windows={[[12, 13], [44, 13]]} />
        <Glow x={132} y={82} r={30} id={glow} />
        {ground(2, 250, 128)}
      </>
    ),
    right: (glow) => (
      <>
        <rect x="110" y="44" width="38" height="116" fill={LIT} />
        <path d="M104 46 L129 8 L154 46 Z" fill={PALE} />
        <Glow x={129} y={64} r={24} id={glow} />
        <circle cx="129" cy="64" r="10" fill={LAMP} opacity="0.7" />
        <path d="M129 58 V64 L134 67" stroke={DEEP} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <House x={44} y={86} w={62} roof={27} windows={[[10, 13], [42, 13]]} />
        <House x={154} y={80} w={58} roof={29} windows={[[10, 13], [38, 13]]} door={24} />
        {ground(10, 250, 128)}
      </>
    ),
  },
  // Lighthouse Point: a chapel with its windows lit, and the light itself.
  faith: {
    left: (glow) => (
      <>
        <rect x="112" y="80" width="98" height="80" fill={BODY} />
        <path d="M104 82 L122 54 H200 L218 82 Z" fill={LIT} />
        <rect x="74" y="54" width="42" height="106" fill={LIT} />
        <path d="M69 56 L95 14 L121 56 Z" fill={PALE} />
        <path d="M93.2 16 V2 H96.8 V16 Z M88 5.4 H102 V9 H88 Z" fill={PALE} />
        <Glow x={95} y={82} r={26} id={glow} />
        {arch(89, 70, 12, 21)}
        {arch(130, 92, 10, 19)}
        {arch(156, 92, 10, 19)}
        {arch(182, 92, 10, 19)}
        {ground(22, 258, 126)}
      </>
    ),
    right: (glow, beam) => (
      <>
        {/* The light goes out both ways: widest where it's faintest. (It stands to the right, so a
            wide card in front doesn't hide the lamp.) */}
        <path d="M196 34 L-260 -58 V66 Z" fill={`url(#${beam})`} opacity="0.5" />
        <path d="M196 34 L-260 -22 V42 Z" fill={`url(#${beam})`} opacity="0.6" />
        <path d="M196 34 L420 -22 V54 Z" fill={`url(#${beam})`} opacity="0.5" />
        <path d="M196 34 L420 -2 V40 Z" fill={`url(#${beam})`} opacity="0.6" />
        <House x={102} y={96} w={56} roof={23} windows={[[10, 11], [38, 11]]} />
        <path d="M172 160 L183 52 H209 L220 160 Z" fill={LIT} />
        <path d="M180.6 76 L179 92 H213 L211.4 76 Z M176.8 112 L175.2 128 H216.8 L215.2 112 Z" fill={BODY} />
        <rect x="174" y="46" width="44" height="7" rx="2.5" fill={PALE} />
        <Glow x={196} y={34} r={44} id={glow} />
        <rect x="183" y="24" width="26" height="22" rx="2" fill="#ffe6a8" />
        <path d="M191.5 24 V46 M200.5 24 V46" stroke={BODY} strokeWidth="2.2" />
        <path d="M178 26 Q196 2 214 26 Z" fill={PALE} />
        <circle cx="196" cy="10" r="3.6" fill={PALE} />
        {ground(62, 270, 128)}
      </>
    ),
  },
};

/** One of a subject's two places, as wide as `className` says. */
export function Landmark({ subject, side, className }: { subject: SubjectId; side: Side; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const glow = `lm-g${id}`;
  const beam = `lm-b${id}`;
  return (
    <svg viewBox="0 0 264 160" className={className} style={{ overflow: "visible" }} aria-hidden>
      <defs>
        <radialGradient id={glow}>
          <stop offset="0" stopColor={LAMP} stopOpacity="0.5" />
          <stop offset="0.4" stopColor={LAMP} stopOpacity="0.16" />
          <stop offset="1" stopColor={LAMP} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={beam} gradientUnits="userSpaceOnUse" cx="196" cy="34" r="430">
          <stop offset="0" stopColor="#ffeab0" stopOpacity="0.6" />
          <stop offset="0.3" stopColor="#f6d682" stopOpacity="0.2" />
          <stop offset="1" stopColor="#f6d682" stopOpacity="0" />
        </radialGradient>
      </defs>
      {PLACES[subject][side](glow, beam)}
    </svg>
  );
}
