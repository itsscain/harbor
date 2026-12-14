"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Volume2 } from "lucide-react";
import { WallPortal } from "../fx/WallPortal";
import { wantsStillness } from "../fx/transition";
import { Pressable } from "../Pressable";
import { speak } from "@/lib/kiosk/feedback";
import { onColor } from "@/lib/kiosk/colors";
import { KID_INTRO_LINES } from "@/lib/kiosk/coach";
import { Lens, TourCard, useSpot, type Side } from "./spot";

type Step = {
  id: string;
  target: string;
  /** What the card says — and, word for word, what's read aloud (lib/kiosk/coach.ts keeps the
   *  lines, so check-coach holds each one in the voice library). */
  line: string;
  prefer?: Side | Side[];
  pad?: number;
  radius?: number;
  /** A soft ring on the part: "tap here". */
  tap?: boolean;
};

/** The four things a kid needs to know about their own screen, each one short enough to say in a
 *  breath. Order matters: what to do first, then what it earns, then the way out when it's hard. */
export const KID_INTRO: Step[] = [
  // (Below it, else beside it: the card must never sit on the step's own name and picture.)
  { id: "do", target: ".kid-card .now-ctl:not([data-start])", line: KID_INTRO_LINES.do, prefer: ["below", "right", "left", "above"], pad: 12, radius: 30, tap: true },
  { id: "boat", target: ".kid-card .vg", line: KID_INTRO_LINES.boat, prefer: "below", pad: 0, radius: 26 },
  { id: "stars", target: '[data-tour="kid-stars"]', line: KID_INTRO_LINES.stars, prefer: "below", pad: 8, radius: 30 },
  { id: "break", target: '[data-tour="kid-break"]', line: KID_INTRO_LINES.break, prefer: "above", pad: 8, radius: 26 },
];

/** A kid's first time on their own screen. The same lens as the wall's look around, in the kid's
 *  own color, with big words that are also read aloud (a kid who isn't reading yet follows the
 *  light and the voice). Parts that aren't on the screen right now are left out: with nothing to
 *  do there's no big button to point at. Never more than four taps; "Skip" is always there. */
export function KidIntro({ name, tone, sound, onDone }: { name: string; tone: string; sound: boolean; onDone: () => void }) {
  // Which parts are really here (decided once, as it opens).
  const [steps] = useState<Step[]>(() => KID_INTRO.filter((s) => !!document.querySelector(`.kiosk-root ${s.target}`)));
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const titleId = useId();
  const step = steps[Math.min(i, steps.length - 1)] as Step | undefined;
  const { box, looked } = useSpot(step?.target ?? null, step?.id ?? "none");
  const last = i >= steps.length - 1;

  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  // Nothing to show (an empty screen): there's no guide to give.
  const none = steps.length === 0;
  useEffect(() => {
    if (none) done.current();
  }, [none]);

  // Each line is said as its card arrives.
  const line = step?.line;
  useEffect(() => {
    if (!line || !sound) return;
    const id = window.setTimeout(() => speak(line), 380);
    return () => window.clearTimeout(id);
  }, [line, sound]);

  const finish = useCallback(() => {
    if (wantsStillness()) {
      done.current();
      return;
    }
    setLeaving(true);
    window.setTimeout(() => done.current(), 260);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish]);

  if (!step) return null;
  return (
    <WallPortal>
      <div className="tour" data-kid data-leaving={leaving || undefined} style={{ "--tour-tone": tone } as CSSProperties}>
        <div className="tour__catch" />
        <Lens box={box} pad={step.pad ?? 8} radius={step.radius ?? 26} />
        {step.tap && box && <span className="tour__tap" style={{ transform: `translate3d(${box.x + box.w / 2}px, ${box.y + box.h / 2}px, 0)` }} aria-hidden />}
        <TourCard box={box} ready={looked} prefer={step.prefer} labelledBy={titleId}>
          <div className="tour__panel">
            <div key={step.id} className="tide-fade">
              <div className="flex items-center justify-between gap-3">
                {i === 0 ? (
                  <p className="truncate text-[16px] font-bold text-kmute">{name}, this is your screen.</p>
                ) : (
                  <ol className="tour__dots" aria-label={`Part ${i + 1} of ${steps.length}`}>
                    {steps.map((s, n) => (
                      <li key={s.id} data-on={n === i || undefined} data-seen={n < i || undefined} />
                    ))}
                  </ol>
                )}
                {sound && (
                  <button type="button" onClick={() => speak(step.line)} aria-label="Hear it again" className="kiosk-tap -my-1.5 -mr-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-kmute">
                    <Volume2 className="h-[22px] w-[22px]" />
                  </button>
                )}
              </div>
              <h2 id={titleId} className="mt-2 text-balance font-display text-[30px] font-extrabold leading-[1.12] tracking-tight text-ktext">
                {step.line}
              </h2>
            </div>
            <div className="mt-5 flex items-center gap-3">
              {!last && (
                <button type="button" onClick={finish} className="kiosk-tap min-h-12 rounded-2xl px-4 text-[17px] font-semibold text-kmute">
                  Skip
                </button>
              )}
              <Pressable
                haptics
                fx="tab-switch"
                sound={sound}
                onClick={() => (last ? finish() : setI((n) => n + 1))}
                className="flex h-[60px] flex-1 items-center justify-center gap-2.5 rounded-[20px] font-display text-[22px] font-extrabold"
                style={{ background: tone, color: onColor(tone) }}
              >
                {last ? (
                  <>
                    <Check className="h-6 w-6" strokeWidth={3} /> Got it
                  </>
                ) : (
                  <>
                    Next <ArrowRight className="h-6 w-6" strokeWidth={2.6} />
                  </>
                )}
              </Pressable>
            </div>
          </div>
        </TourCard>
      </div>
    </WallPortal>
  );
}
