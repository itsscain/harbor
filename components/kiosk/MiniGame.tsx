"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { X } from "lucide-react";
import { play, haptic, HAPTIC } from "@/lib/kiosk/feedback";
import { Confetti } from "./Confetti";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { Rolling } from "./fx/Rolling";
import { wantsStillness } from "./fx/transition";

const INSIDE = ["⭐", "🐢", "🦊", "🐠", "🌈", "🍪", "🎈", "🐙", "🦄", "🐬", "🌟", "🍓"];
const SECONDS = 45;
const LANES = 7;

type Bubble = { id: number; pic: string; lane: number; size: number; secs: number; sway: number; y: number };
type Pop = { id: number; x: number; y: number; size: number; pic: string };

/** Play time — the treat for finishing everything: bubbles drift up from the deep, and each one
 *  plays a soft note when it pops (they climb a scale, so popping makes a tune). No points, no
 *  losing, nothing to farm; it ends by itself. */
export function MiniGame({ childName, sound = true, haptics = true, onClose }: { childName: string; sound?: boolean; haptics?: boolean; onClose: () => void }) {
  const [popped, setPopped] = useState(0);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);
  const [over, setOver] = useState(false);
  const [still] = useState(wantsStillness);
  const next = useRef(0);
  const lane = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => setOver(true), SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, []);

  // A new bubble every little while, each in the next lane over, so they never pile up.
  useEffect(() => {
    if (over) return;
    const timers: number[] = [];
    const blow = () => {
      const id = next.current++;
      lane.current = (lane.current + 2 + Math.floor(Math.random() * 3)) % LANES;
      const b: Bubble = {
        id,
        pic: INSIDE[Math.floor(Math.random() * INSIDE.length)],
        lane: lane.current,
        size: 96 + Math.round(Math.random() * 50),
        secs: 9 + Math.random() * 4,
        sway: 3.4 + Math.random() * 2.2,
        y: 18 + Math.random() * 56,
      };
      setBubbles((all) => [...all, b]);
      timers.push(window.setTimeout(() => setBubbles((all) => all.filter((x) => x.id !== id)), (still ? 5 : b.secs) * 1000));
    };
    blow();
    const id = window.setInterval(blow, 780);
    return () => {
      window.clearInterval(id);
      timers.forEach(clearTimeout);
    };
  }, [over, still]);

  function pop(b: Bubble, el: HTMLElement) {
    const box = el.getBoundingClientRect();
    setBubbles((all) => all.filter((x) => x.id !== b.id));
    setPops((all) => [...all.slice(-8), { id: b.id, x: box.x + box.width / 2, y: box.y + box.height / 2, size: b.size, pic: b.pic }]);
    window.setTimeout(() => setPops((all) => all.filter((x) => x.id !== b.id)), 1100);
    setPopped((n) => n + 1);
    play("pop", sound, 1, (popped % 8) / 7);
    haptic(HAPTIC.tapMedium, haptics);
  }

  return (
    <div onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} className="bubbles" data-wall="night" data-still={still || undefined} role="dialog" aria-modal="true" aria-label="Play time">
      <span className="bubbles__rays" aria-hidden />
      {!over ? (
        <>
          <p className="calm-word bubbles__hello" aria-hidden>
            Pop the bubbles
          </p>
          {bubbles.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-label="Pop"
              className="bubble"
              onPointerDown={(e) => {
                e.stopPropagation();
                pop(b, e.currentTarget);
              }}
              style={{ left: `${((b.lane + 0.5) / LANES) * 100}%`, width: b.size, height: b.size, marginLeft: -b.size / 2, "--secs": `${b.secs}s`, "--y": `${b.y}%` } as CSSProperties}
            >
              <span className="bubble__skin" style={{ "--sway": `${b.sway}s` } as CSSProperties}>
                <StepPic e={b.pic} />
              </span>
            </button>
          ))}
          {pops.map((p) => (
            <span key={p.id} className="bubble-pop" style={{ left: p.x, top: p.y, "--size": `${p.size}px` } as CSSProperties} aria-hidden>
              <span className="bubble-pop__ring" />
              <span className="bubble-pop__ring bubble-pop__ring--b" />
              <StepPic e={p.pic} className="bubble-pop__pic" />
            </span>
          ))}
          <div className="bubbles__time" aria-hidden>
            <span style={{ animationDuration: `${SECONDS}s` }} />
          </div>
          <span className="bubbles__count kid-pill" aria-label={`${popped} popped`}>
            <Rolling value={popped} className="font-display text-[26px] font-bold" />
          </span>
        </>
      ) : (
        <div className="calm-mid">
          {!still && <Confetti count={44} spread={460} accent="#8fd8ee" />}
          <h2 className="calm-title calm-title--big tide-in relative">Nice popping, {childName}!</h2>
          <p className="calm-line tide-in relative" style={{ "--i": 3 } as CSSProperties}>
            You popped {popped} {popped === 1 ? "bubble" : "bubbles"}.
          </p>
          <Pressable haptics={haptics} onClick={onClose} className="calm-btn tide-in relative" style={{ "--i": 6 } as CSSProperties}>
            All done
          </Pressable>
        </div>
      )}
      <button type="button" onClick={onClose} aria-label="Close" className="calm-x kiosk-tap">
        <X className="h-6 w-6" />
      </button>
    </div>
  );
}
