"use client";

import type { CSSProperties, ReactNode } from "react";
import { Pause, Play, Plus } from "lucide-react";
import { addTime, clockLeft, pauseTimer, resumeTimer, secondsLeft, startTimer, stopTimer, useClock, useKidTimers, type KidTimer } from "@/lib/kiosk/kidTimer";
import { feedback } from "@/lib/kiosk/feedback";
import { DrawCheck } from "./fx/DrawCheck";
import { KidScreen, useLeave } from "./child/KidScreen";
import { Pressable } from "./Pressable";

const CHOICES = [1, 2, 5, 10, 15, 20];
const GOLD = "#f3c064";

/** Time you can see: pick a few minutes and a big ring of color empties as they go by. Closing
 *  it doesn't stop it — it keeps going small on the wall (`KidTimers`) and rings when it's over. */
export function TransitionTimer({ kid, tone, haptics, sound, onClose }: { kid: string; tone: string; haptics: boolean; sound: boolean; onClose: () => void }) {
  const timer = useKidTimers().get(kid) ?? null;
  const now = useClock(!!timer?.endAt);
  const left = timer ? secondsLeft(timer, now) : 0;
  const over = !!timer && left <= 0;
  return (
    <KidScreen title={over ? "Time's up!" : "Timer"} tone={tone} onClose={onClose}>
      {timer ? <Running kid={kid} timer={timer} left={left} tone={tone} haptics={haptics} /> : <Pick kid={kid} fx={{ haptics, sound }} />}
    </KidScreen>
  );
}

function Pick({ kid, fx }: { kid: string; fx: { haptics: boolean; sound: boolean } }) {
  return (
    <div className="flex w-full flex-col items-center">
      <p className="tide-in mb-7 text-[20px] font-medium text-kmute">How long?</p>
      <div className="grid w-full max-w-[760px] grid-cols-3 gap-4">
        {CHOICES.map((m, i) => (
          <Pressable
            key={m}
            haptics={fx.haptics}
            onClick={() => {
              feedback("select", fx);
              startTimer(kid, m * 60);
            }}
            className="tide-in flex min-h-[148px] flex-col items-center justify-center rounded-[30px]"
            style={{ "--i": i + 1, background: "color-mix(in srgb, var(--tone) 16%, rgba(255,255,255,.05))", boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--tone) 34%, transparent)" } as CSSProperties}
          >
            <span className="font-display text-[54px] font-extrabold leading-none tabular-nums text-ktext">{m}</span>
            <span className="mt-2 text-[17px] font-semibold text-kmute">{m === 1 ? "minute" : "minutes"}</span>
          </Pressable>
        ))}
      </div>
    </div>
  );
}

function Running({ kid, timer, left, tone, haptics }: { kid: string; timer: KidTimer; left: number; tone: string; haptics: boolean }) {
  const leave = useLeave();
  const over = left <= 0;
  const paused = timer.endAt == null;
  // The last bit of time turns gold.
  const color = left <= Math.min(60, timer.total * 0.2) ? GOLD : tone;
  return (
    <div className="flex w-full flex-col items-center">
      <Dial value={over ? 1 : left / timer.total} color={color} paused={paused}>
        {over ? <DrawCheck className="h-[38%] w-[38%]" strokeWidth={2.6} /> : <span className="font-display text-[clamp(52px,9vmin,92px)] font-extrabold leading-none tabular-nums tracking-tight text-ktext">{clockLeft(left)}</span>}
      </Dial>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
        {over ? (
          <>
            <button type="button" onClick={() => startTimer(kid, 120)} className="calm-btn calm-btn--quiet kiosk-tap !mt-0">
              2 more minutes
            </button>
            <Pressable
              haptics={haptics}
              onClick={() => {
                // Sink away first: without its timer this page would turn back into "How long?".
                leave();
                window.setTimeout(() => stopTimer(kid), 300);
              }}
              className="calm-btn !mt-0"
            >
              Okay
            </Pressable>
          </>
        ) : (
          <>
            <button type="button" onClick={() => (paused ? resumeTimer(kid) : pauseTimer(kid))} className="calm-btn calm-btn--quiet kiosk-tap !mt-0 min-w-[152px]">
              {paused ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
              {paused ? "Start" : "Pause"}
            </button>
            <button type="button" onClick={() => addTime(kid, 60)} className="calm-btn calm-btn--quiet kiosk-tap !mt-0">
              <Plus className="h-5 w-5" strokeWidth={2.6} /> 1 minute
            </button>
            <button type="button" onClick={() => stopTimer(kid)} className="calm-btn calm-btn--quiet kiosk-tap !mt-0">
              Stop
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** The ring of time left: thick enough to read from across the kitchen. */
function Dial({ value, color, paused, children }: { value: number; color: string; paused: boolean; children: ReactNode }) {
  const R = 120;
  const C = 2 * Math.PI * R;
  return (
    <div className="kid-dial tide-in" data-paused={paused || undefined} style={{ "--dial": color } as CSSProperties}>
      <span className="kid-dial__glow" aria-hidden />
      <svg viewBox="0 0 300 300" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="150" cy="150" r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="38" />
        <circle
          cx="150"
          cy="150"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="38"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - Math.max(0.0001, value))}
          style={{ transition: "stroke-dashoffset 300ms linear, stroke 1200ms var(--ease-tide)" }}
        />
      </svg>
      <span className="relative flex h-full w-full items-center justify-center" style={{ color }}>
        {children}
      </span>
    </div>
  );
}
