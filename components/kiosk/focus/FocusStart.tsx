"use client";

import { useEffect } from "react";
import { BellRing, Sailboat } from "lucide-react";
import type { KioskStep } from "@/lib/kiosk/types";
import { memberInk, memberTint } from "@/lib/kiosk/colors";
import { FOCUS_PLAN } from "@/lib/kiosk/coach";
import { stepAllowMin } from "@/lib/kiosk/focus";
import { ensureClock } from "@/lib/kiosk/focusClock";
import { Pressable } from "../Pressable";
import { solidFill } from "../step/StepStage";

/** ADHD support: how a routine begins. One card, one button. It says how much there is and the
 *  plan for when the bell rings, and nothing is timed until they press it: a clock is for a kid
 *  who's here. (Same box as a step, so it's sized the same way: `.now-*` in globals.css.) */
export function FocusStart({ name, steps, until, tone, bell, onGo }: { name: string; steps: number; until: string | null; tone: string; /** Their steps are timed, so there's a bell to plan for. */ bell: boolean; onGo: () => void }) {
  return (
    <div className="step-in now-step">
      <div className="now-words">
        <span className="now-picbtn relative inline-flex flex-col items-center">
          <span className="now-pic step-float" style={{ background: `radial-gradient(circle at 50% 34%, ${memberTint(tone, 14)}, ${memberTint(tone, 26)})`, color: memberInk(tone, 60) }}>
            <Sailboat className="h-[46%] w-[46%]" strokeWidth={1.7} aria-hidden />
          </span>
        </span>
        <div className="now-text">
          <p className="mb-1 inline-flex items-center gap-1.5 text-[14px] font-bold text-kmute">
            {steps === 1 ? "One step" : `${steps} steps`}
            {until ? ` · until ${until}` : ""}
          </p>
          <h2 className="now-label font-display font-extrabold tracking-tight text-ktext">{name}</h2>
          <p className="now-hint font-medium text-kmute">
            {bell ? (
              <>
                <BellRing className="mr-1.5 inline h-[1em] w-[1em] -translate-y-px text-kbeacon" strokeWidth={2.3} aria-hidden />
                {FOCUS_PLAN}
              </>
            ) : (
              "One step at a time."
            )}
          </p>
        </div>
      </div>
      <div className="now-ctl" data-start>
        <Pressable haptics onClick={onGo} className="now-go flex w-full items-center justify-center gap-2.5 rounded-[22px] font-display font-extrabold" style={solidFill(tone)}>
          Let&apos;s go
        </Pressable>
      </div>
    </div>
  );
}

/** Keeps the step that's on a kid's card timed (ADHD support). It draws nothing. `on` is false
 *  for a kid without the support, a routine they haven't begun, or one that isn't open. */
export function FocusKeep({ on, day, childId, routineId, step, closesIn, left }: { on: boolean; day: string; childId: string; routineId: string | null; step: KioskStep | null; closesIn: number | null; left: number }) {
  const allow = on && step ? stepAllowMin(step, { closesIn, left }) : null;
  const stepId = step?.id ?? null;
  useEffect(() => {
    if (!stepId || !routineId || allow == null) return;
    ensureClock({ key: `${day}:${childId}:${stepId}`, childId, stepId, routineId, allowMin: allow }, Date.now());
    // (The allowance is fixed when the step begins: it doesn't shrink as the minutes go by.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, childId, routineId, stepId, allow != null]);
  return null;
}
