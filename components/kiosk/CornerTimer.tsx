"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Lightbulb, Waves } from "lucide-react";
import type { KioskCorner } from "@/lib/kiosk/types";
import { speak } from "@/lib/kiosk/feedback";
import { clockLeft, useClock } from "@/lib/kiosk/kidTimer";
import { Confetti } from "./Confetti";
import { Pressable } from "./Pressable";
import { Ring } from "./fx/Ring";
import { DrawCheck } from "./fx/DrawCheck";

const CALM = "#8fc7e8";

/** Calm time, on a kid's big card: a ring that empties slowly, and the gentle plan a grown-up
 *  sent, read aloud once. When it's over, a warm "welcome back". Never shaming. */
export function CornerTimer({ corner, childName, readAloud, reducedMotion = false, onBreathe }: { corner: KioskCorner; childName: string; readAloud: boolean; reducedMotion?: boolean; onBreathe?: () => void }) {
  const total = Math.max(60, corner.duration_minutes * 60);
  const now = useClock(true, 1000);
  const [began] = useState(() => new Date(corner.started_at).getTime());
  const left = Math.max(0, (began + total * 1000 - now) / 1000);
  const done = left <= 0;
  const plan = corner.plan;

  // Say the plan once, when the card first appears.
  const spoken = useRef(false);
  useEffect(() => {
    if (spoken.current || !readAloud || !corner.plan) return;
    spoken.current = true;
    const p = corner.plan;
    const parts = [p.encouragement, ...(p.steps ?? []), p.reminder].filter(Boolean);
    if (parts.length) speak(parts.join(" "), readAloud);
  }, [readAloud, corner.plan]);

  if (done) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
        {!reducedMotion && <Confetti count={26} accent={CALM} />}
        <span className="tide-in flex h-32 w-32 items-center justify-center rounded-full" style={{ background: `${CALM}2b`, color: CALM }}>
          <DrawCheck className="h-16 w-16" strokeWidth={2.6} />
        </span>
        <p className="tide-in mt-6 font-display text-[40px] font-extrabold leading-tight text-ktext" style={{ "--i": 2 } as CSSProperties}>
          Welcome back, {childName}
        </p>
        <p className="tide-in mt-2 max-w-md text-balance text-[19px] text-kmute" style={{ "--i": 4 } as CSSProperties}>
          {plan?.encouragement || "A fresh start."}
        </p>
      </div>
    );
  }

  return (
    <div className="corner">
      <div className="corner__ring tide-in">
        <Ring value={left / total} size={220} stroke={14} color={CALM} track="rgba(255,255,255,.1)" className="corner__dial">
          <span className="font-display text-[54px] font-extrabold leading-none tabular-nums text-ktext">{clockLeft(left)}</span>
        </Ring>
        {onBreathe && (
          <Pressable haptics fx="break" onClick={onBreathe} className="mt-6 inline-flex min-h-[58px] items-center gap-2.5 rounded-full px-7 text-[18px] font-bold text-ktext" style={{ background: `${CALM}2e`, boxShadow: `inset 0 0 0 1.5px ${CALM}55` }}>
            <Waves className="h-5 w-5" style={{ color: CALM }} /> Breathe with me
          </Pressable>
        )}
      </div>
      <div className="corner__plan">
        <p className="tide-in font-display text-[32px] font-extrabold leading-tight tracking-tight text-ktext" style={{ "--i": 1 } as CSSProperties}>
          Calm time
        </p>
        <p className="tide-in mt-1 text-[18px] text-kmute" style={{ "--i": 2 } as CSSProperties}>
          Take your time, {childName}. I&apos;m right here.
        </p>
        {plan?.steps && plan.steps.length > 0 && (
          <ol className="mt-5 space-y-2.5">
            {plan.steps.map((s, i) => (
              <li key={i} className="tide-in flex items-start gap-3.5 rounded-[18px] bg-white/[.06] px-4 py-3" style={{ "--i": i + 3 } as CSSProperties}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-[16px] font-bold" style={{ background: `${CALM}2e`, color: CALM }}>
                  {i + 1}
                </span>
                <span className="pt-0.5 text-[18px] font-medium leading-snug text-ktext">{s}</span>
              </li>
            ))}
          </ol>
        )}
        {plan?.reminder && (
          <p className="tide-in mt-3.5 flex items-start gap-2.5 text-[17px] leading-snug text-kmute" style={{ "--i": 7 } as CSSProperties}>
            <Lightbulb className="mt-0.5 h-5 w-5 shrink-0" style={{ color: CALM }} /> {plan.reminder}
          </p>
        )}
      </div>
    </div>
  );
}
