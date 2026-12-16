"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { paletteAt } from "@/lib/kiosk/sky";
import { SHOP_BY_ID, modelOf, type BoatLook } from "@/lib/learn/boats";
import { boatSound, petVoice, sfx } from "@/lib/learn/sfx";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { Confetti } from "../../Confetti";
import { Glyph } from "../art/Glyph";
import { useShortScreen } from "../music/kit/layout";
import { Afloat, AtSea, SEA_NIGHT, SEA_SUN } from "./AtSea";
import { SideBoat } from "./Boat";
import { RIG_BY_ID } from "./pets";
import type { PetReact } from "./Pet";

// Sail mode: the boat, out on Harbor's own water, just for fun. Tap the water to sail there; sound
// the horn, jump a wave, make the pet do a trick, use the boat's special (a galleon's cannon, a
// longship's oars, a ducky's squeak), run the day on to sunset and into the night (the sun really
// goes down, the lighthouse comes on), call up rain, a rainbow or snow, and say hello to the
// dolphins. No shells here: it's the reward, not the work.

type Time = "day" | "dusk" | "night";
type Sky = "sun" | "rain" | "snow" | "rainbow";
/** The minute of the day each one is (the sky, the light and the lighthouse follow from it). */
const HOUR: Record<Time, number> = { day: 9 * 60 + 40, dusk: SEA_SUN.set - 16, night: SEA_NIGHT };
const NEXT: Record<Time, { to: Time; label: string; icon: string }> = {
  day: { to: "dusk", label: "Sunset", icon: "🌅" },
  dusk: { to: "night", label: "Night", icon: "🌙" },
  night: { to: "day", label: "Morning", icon: "☀️" },
};
const WEATHER: Record<Sky, { to: Sky; label: string; icon: string }> = {
  sun: { to: "rain", label: "Rain", icon: "🌧️" },
  rain: { to: "rainbow", label: "Rainbow", icon: "🌈" },
  rainbow: { to: "snow", label: "Snow", icon: "❄️" },
  snow: { to: "sun", label: "Sunshine", icon: "☀️" },
};
const SPECIAL: Record<string, { label: string; icon: string }> = {
  galleon: { label: "Cannon", icon: "🎉" },
  viking: { label: "Row", icon: "🌊" },
  duck: { label: "Squeak", icon: "🦆" },
  tug: { label: "Puff", icon: "💨" },
  paddle: { label: "Full steam", icon: "💨" },
  default: { label: "Gust", icon: "🌬️" },
};
const FRIENDS = ["🐬", "🐋", "🐠", "🐳", "🦭", "🐢"];
const now = () => Date.now();
/** It starts at the hour it is outside. */
const hourNow = (): Time => {
  const h = new Date().getHours();
  return h >= 20 || h < 6 ? "night" : h >= 17 ? "dusk" : "day";
};

export function SailMode({ look, reduced, onBack }: { look: BoatLook; reduced: boolean; onBack: () => void }) {
  const [x, setX] = useState(48);
  const [faceLeft, setFaceLeft] = useState(false);
  const [sailed, setSailed] = useState(false);
  const [time, setTime] = useState<Time>(hourNow);
  const [min, setMin] = useState(() => HOUR[time]);
  const [sky, setSky] = useState<Sky>("sun");
  const [hop, setHop] = useState(0);
  const [petReact, setPetReact] = useState<PetReact>(null);
  const [burst, setBurst] = useState<{ k: number; kind: "notes" | "confetti" | "splash" | "bubbles" | "wind" } | null>(null);
  const [friend, setFriend] = useState<{ k: number; e: string; left: boolean } | null>(null);
  const [fast, setFast] = useState(0);
  const run = useRef(0);
  const short = useShortScreen();
  const model = modelOf(look);
  const special = SPECIAL[model] ?? SPECIAL.default;
  const night = paletteAt(min, SEA_SUN).dark > 0.6;
  useEffect(() => {
    void say(SAY.sailHello);
    return () => {
      run.current = -1;
    };
  }, []);

  const sail = (to: number) => {
    if (Math.abs(to - x) < 2) return;
    setFaceLeft(to < x);
    setX(to);
    setSailed(true);
  };
  const sailTo = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    sail(Math.max(17, Math.min(83, ((e.clientX - r.left) / r.width) * 100)));
    sfx("whoosh");
  };
  const fire = (kind: NonNullable<typeof burst>["kind"]) => {
    const k = now();
    setBurst({ k, kind });
    window.setTimeout(() => setBurst((f) => (f?.k === k ? null : f)), 2600);
  };
  const horn = () => {
    boatSound(model === "tug" ? "toot" : model === "duck" ? "duck" : "horn");
    fire("notes");
  };
  const jump = () => {
    setHop((h) => h + 1);
    boatSound("splash");
    window.setTimeout(() => fire("splash"), 700);
  };
  const trick = () => {
    if (!look.pet) return;
    const rig = RIG_BY_ID.get(look.pet);
    if (rig) petVoice(rig.voice);
    setPetReact((r) => ({ mood: "cheer", k: (r?.k ?? 0) + 1 }));
  };
  const doSpecial = () => {
    if (model === "galleon") {
      boatSound("cannon");
      fire("confetti");
    } else if (model === "duck") {
      boatSound("duck");
      fire("bubbles");
    } else if (model === "viking" || model === "tug" || model === "paddle") {
      boatSound(model === "viking" ? "splash" : "toot");
      // Full speed for a moment (a newer press keeps it going).
      const k = now();
      setFast(k);
      window.setTimeout(() => setFast((f) => (f === k ? 0 : f)), 2600);
    } else {
      // A gust in the sails: off it goes, the way it's facing.
      boatSound("sail");
      fire("wind");
      const on = faceLeft ? x - 24 : x + 24;
      sail(on > 83 ? 17 : on < 17 ? 83 : on);
    }
  };
  /** On to the next part of the day: the hours in between go by in a few seconds. */
  const runOn = () => {
    sfx("pick");
    const to = NEXT[time].to;
    setTime(to);
    if (reduced) return setMin(HOUR[to]);
    const from = min;
    const span = (HOUR[to] - from + 1440) % 1440;
    const t0 = performance.now();
    const id = ++run.current;
    let last = 0;
    const step = (t: number) => {
      if (run.current !== id) return;
      const f = Math.min(1, (t - t0) / 3600);
      // Ten looks a second is plenty for a sky (the sun's own slide is smoothed by the stylesheet).
      if (f === 1 || t - last > 95) {
        last = t;
        setMin((from + span * f * f * (3 - 2 * f)) % 1440);
      }
      if (f < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const changeSky = () => {
    sfx("pick");
    setSky((s) => WEATHER[s].to);
  };
  const callFriend = () => {
    const k = now();
    sfx("splash");
    setFriend({ k, e: FRIENDS[k % FRIENDS.length], left: k % 2 === 0 });
    window.setTimeout(() => setFriend((f) => (f?.k === k ? null : f)), 5400);
  };

  return (
    <div className="l-sailing">
      <AtSea min={min} weather={sky === "rain" || sky === "snow" ? sky : "fair"}>
        {sky === "rainbow" && <Rainbow />}
        {!night &&
          [0, 1].map((i) => (
            <svg key={i} viewBox="0 0 30 12" className="sm-gull" style={{ top: `${17 + i * 9}cqh`, width: 32 - i * 8, animationDelay: `${-9 - i * 13}s`, "--at": 0.3 + i * 0.2 } as CSSProperties} aria-hidden>
              <path d="M2 8 Q8 1 15 7 Q22 1 28 8" fill="none" stroke="#2a3b52" strokeOpacity="0.72" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          ))}
        {friend && (
          <span key={friend.k} className="sm-friend" data-left={friend.left || undefined} aria-hidden>
            <span className="sm-friend__leap">
              <Glyph e={friend.e} size={short ? 110 : 136} />
            </span>
          </span>
        )}
        {/* The sea: tap it to sail there. */}
        <div className="l-sailing__water" onPointerDown={sailTo} />
        <Afloat size={short ? 330 : 400} x={x}>
          <div className="pointer-events-none relative" style={{ transform: faceLeft ? "scaleX(-1)" : undefined, transition: "transform 0.5s" }}>
            <span key={hop} className={cn("block", hop > 0 && "bt-hop")} style={{ transformOrigin: "50% 85%" }}>
              <SideBoat look={look} size={short ? 330 : 400} showTrail night={night} petReact={petReact} petTappable className={fast ? "sm-fast" : undefined} />
            </span>
            {burst && <Burst key={burst.k} kind={burst.kind} />}
          </div>
        </Afloat>
      </AtSea>

      {/* Top: back, and the boat's name. */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-3 p-5">
        <button type="button" onClick={() => (sfx("tap"), onBack())} aria-label="Back to the Shipyard" className="l-pill l-pill--over" data-round>
          <ArrowLeft className="h-6 w-6" strokeWidth={2.6} />
        </button>
        <span className="l-pill l-pill--over text-[22px] font-extrabold">{look.name ? `The ${look.name}` : SHOP_BY_ID.get(look.boat)?.name ?? "My boat"}</span>
        <span className="l-pill l-pill--over l-sailhint ml-auto text-[17px] font-semibold" data-gone={sailed || undefined}>
          Tap the water to sail
        </span>
      </div>

      {/* Bottom: things to do. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-5">
        <div className="l-sailbar pointer-events-auto">
          <Do label="Horn" icon={model === "duck" ? "🦆" : "📯"} onClick={horn} />
          <Do label="Jump" icon="🌊" onClick={jump} />
          <Do label={look.pet ? "Pet trick" : "No pet yet"} icon="🦜" off={!look.pet} onClick={trick} />
          <Do label={special.label} icon={special.icon} onClick={doSpecial} />
          <Do label={NEXT[time].label} icon={NEXT[time].icon} onClick={runOn} />
          <Do label={WEATHER[sky].label} icon={WEATHER[sky].icon} onClick={changeSky} />
          <Do label="Sea friends" icon="🐬" onClick={callFriend} />
        </div>
      </div>
    </div>
  );
}

/** One thing to do, on the bar at the bottom. */
function Do({ label, icon, off, onClick }: { label: string; icon: string; off?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={off} onClick={onClick} className="l-sailbar__do">
      <Glyph e={icon} size={40} />
      {label}
    </button>
  );
}

/** A rainbow over the far shore, brightest at the top and gone before it meets the water. */
function Rainbow() {
  return (
    <svg viewBox="0 0 400 200" className="sm-rainbow" aria-hidden>
      <defs>
        <linearGradient id="sm-rainbow-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.1" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="sm-rainbow-mask">
          <rect width="400" height="200" fill="url(#sm-rainbow-fade)" />
        </mask>
      </defs>
      <g mask="url(#sm-rainbow-mask)" fill="none" strokeWidth="8.6">
        {["#f2777a", "#f7ab5e", "#f9e08a", "#86d79b", "#74bdf0", "#a391ec"].map((c, i) => (
          <path key={c} d={`M${18 + i * 8} 200 A${182 - i * 8} ${182 - i * 8} 0 0 1 ${382 - i * 8} 200`} stroke={c} />
        ))}
      </g>
    </svg>
  );
}

/** A little burst from the boat: horn notes, the cannon's lights, a splash, bubbles or a gust. */
function Burst({ kind }: { kind: "notes" | "confetti" | "splash" | "bubbles" | "wind" }) {
  if (kind === "confetti") {
    return (
      <span className="absolute left-[78%] top-[34%] h-0 w-0">
        <Confetti count={34} spread={250} />
      </span>
    );
  }
  if (kind === "wind") {
    return (
      <span className="absolute inset-0" aria-hidden>
        {[22, 38, 54, 68].map((top, i) => (
          <i key={top} className="sm-gust" style={{ top: `${top}%`, animationDelay: `${i * 0.09}s` }} />
        ))}
      </span>
    );
  }
  const bits = 7;
  return (
    <span className="pointer-events-none absolute inset-0">
      {Array.from({ length: bits }, (_, i) => {
        const dx = Math.round(Math.cos((i / bits) * Math.PI * 2) * 90);
        const dy = Math.round(-60 - ((i * 37) % 80));
        return (
          <span key={i} className="sm-burst absolute" style={{ left: "50%", top: kind === "splash" ? "78%" : "25%", "--dx": `${dx}px`, "--dy": `${dy}px`, animationDelay: `${(i % 4) * 0.05}s` } as CSSProperties}>
            <Glyph e={kind === "notes" ? "🎵" : "💧"} size={kind === "notes" ? 34 : 26} />
          </span>
        );
      })}
    </span>
  );
}
