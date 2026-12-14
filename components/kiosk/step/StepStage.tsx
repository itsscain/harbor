"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { BellRing, ShieldCheck, Timer, Undo2, Users, Volume2 } from "lucide-react";
import type { KioskStep } from "@/lib/kiosk/types";
import { stepMinutes, stepOptions } from "@/lib/kiosk/steps";
import { memberInk, memberTint, onColor } from "@/lib/kiosk/colors";
import { feedback, play } from "@/lib/kiosk/feedback";
import { Confetti } from "../Confetti";
import { Pressable } from "../Pressable";
import { StepPic } from "../StepPic";
import { DrawCheck } from "../fx/DrawCheck";
import { UNDO_MS } from "./useStepBook";
import { cn } from "@/lib/cn";
import { HoldButton } from "../fx/HoldButton";
import { clockShare, clockWords, type FocusClock } from "@/lib/kiosk/focus";
import { useClock } from "@/lib/kiosk/kidTimer";

/* One step, big — the same on the Today board and on a kid's own screen, so a kid only ever
   learns it once: the picture, the words, and one thing to press. Sized from its box (the
   `.now-*` rules in globals.css), so one kid or eight both fit. */

const stamp = () => Date.now();

/** The step: its picture, its words, and the one button (or the choices, or the little parts). */
export function StepStage({
  step,
  tone,
  timerId,
  eyebrow,
  delay = 0,
  ticks,
  dense = false,
  narrow = false,
  sound,
  hear = true,
  hold = false,
  clock = null,
  onStill,
  onDone,
  onTick,
  onSpeak,
}: {
  step: KioskStep;
  /** ADHD support (lib/kiosk/focus.ts): this step's time, drawn as a ring round its picture.
   *  When the bell has rung and nobody has answered, "Still going" sits under the button. */
  clock?: FocusClock | null;
  onStill?: () => void;
  tone: string;
  /** Names this step's timer, so it keeps running wherever the step is shown. */
  timerId: string;
  /** A small line above the step ("First", "On your own"). */
  eyebrow?: ReactNode;
  /** Wait this long before floating in (the step before it is still lifting away). */
  delay?: number;
  ticks: number[];
  dense?: boolean;
  narrow?: boolean;
  sound: boolean;
  /** Show the read-aloud mark on the picture. */
  hear?: boolean;
  /** They're ticking in a rush: the one big button wants a press and hold. */
  hold?: boolean;
  onDone: () => void;
  onTick: (i: number) => void;
  onSpeak: () => void;
}) {
  const choices = step.kind === "choice" ? stepOptions(step.choice_options) : [];
  const all = step.kind === "substep" ? stepOptions(step.substeps) : [];
  // Every part ticked but the step itself isn't (the wall reloaded at just the wrong moment, or
  // a grown-up took the step back): the one big button finishes it.
  const parts = all.every((_, i) => ticks.includes(i)) ? [] : all;
  const minutes = stepMinutes(step);
  return (
    <div className="step-in now-step" data-asking={clock?.waiting || undefined} style={{ animationDelay: `${delay}ms` }}>
      <div className="now-words">
        <StepPicture step={step} tone={tone} id={timerId} minutes={minutes} sound={sound} hear={hear} small={parts.length > 2 && !narrow} dense={dense} clock={clock} onSpeak={onSpeak} />
        <div className="now-text">
          {step.kind === "together" && (
            <p className="mb-1 inline-flex items-center gap-1.5 text-[14px] font-bold text-kmute">
              <Users className="h-4 w-4" /> With a grown-up
            </p>
          )}
          {eyebrow && <p className="mb-1 inline-flex items-center gap-1.5 text-[14px] font-bold text-kmute">{eyebrow}</p>}
          <h2 className="now-label font-display font-extrabold tracking-tight text-ktext">{step.label}</h2>
          {step.hint && <p className="now-hint font-medium text-kmute">{step.hint}</p>}
        </div>
      </div>

      <div className="now-ctl">
      {choices.length > 0 ? (
        <div className={cn("grid gap-2.5", choices.length === 1 ? "grid-cols-1" : choices.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
          {choices.map((o, i) => (
            <Pressable
              key={i}
              haptics
              onClick={onDone}
              className={cn("now-choice flex items-center justify-center rounded-2xl px-2 font-display font-bold text-ktext", "flex-col", dense ? "gap-0.5" : "gap-1")}
              style={{ background: memberTint(tone, 18), boxShadow: `inset 0 0 0 2px ${memberTint(tone, 50)}` }}
            >
              {o.icon && <StepPic e={o.icon} className={dense ? "h-6 w-6 text-[19px]" : "h-10 w-10 text-[30px]"} />}
              <span className="leading-tight">{o.label}</span>
            </Pressable>
          ))}
        </div>
      ) : parts.length > 0 && narrow ? (
        // A small card shows one little part at a time, in the one big button.
        <Pressable haptics onClick={() => onTick(Math.max(0, parts.findIndex((_, i) => !ticks.includes(i))))} className="now-go flex w-full flex-col items-center justify-center gap-1.5 rounded-[20px] font-display font-extrabold" style={solidFill(tone)}>
          <span key={ticks.length} className="tide-fade leading-none">
            {parts.find((_, i) => !ticks.includes(i))?.label ?? "I did it!"}
          </span>
          <span className="flex gap-1.5" aria-hidden>
            {parts.map((_, i) => (
              <span key={i} className="h-[6px] w-[6px] rounded-full bg-current transition-opacity duration-500" style={{ opacity: ticks.includes(i) ? 1 : 0.35 }} />
            ))}
          </span>
        </Pressable>
      ) : parts.length > 0 ? (
        <div className={cn("now-parts", parts.length > 2 && "grid-cols-2")}>
          {parts.map((o, i) => {
            const on = ticks.includes(i);
            return (
              <Pressable
                key={i}
                haptics
                onClick={() => onTick(i)}
                aria-pressed={on}
                className="now-part flex items-center gap-2.5 rounded-2xl px-3 text-left font-display font-bold text-ktext"
                style={{ background: memberTint(tone, on ? 30 : 13), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, on ? 80 : 32)}` }}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                  style={on ? { background: tone, color: onColor(tone) } : { boxShadow: `inset 0 0 0 2px ${memberTint(tone, 60)}` }}
                >
                  {on && <DrawCheck className="h-4 w-4" strokeWidth={3.6} />}
                </span>
                <span className={cn("min-w-0 leading-tight transition-opacity", on && "opacity-60")}>{o.label}</span>
              </Pressable>
            );
          })}
        </div>
      ) : hold && step.kind !== "approval" ? (
        <HoldButton onHold={onDone} className="now-go tide-fade w-full rounded-[22px] font-display font-extrabold" style={solidFill(tone)}>
          I did it!
        </HoldButton>
      ) : (
        <Pressable haptics onClick={onDone} className="now-go flex w-full items-center justify-center gap-2.5 rounded-[22px] font-display font-extrabold" style={solidFill(tone)}>
          {step.kind === "approval" ? (
            <>
              <ShieldCheck className="h-[1.1em] w-[1.1em]" strokeWidth={2.4} /> Ask a grown-up
            </>
          ) : (
            "I did it!"
          )}
        </Pressable>
      )}
      {clock?.waiting && onStill && (
        <button type="button" onClick={onStill} className="now-still tide-in">
          Still going
        </button>
      )}
      </div>
    </div>
  );
}

/** The big button: the kid's own color, lit from above. */
export function solidFill(tone: string): CSSProperties {
  return {
    color: onColor(tone),
    background: `linear-gradient(180deg, color-mix(in srgb, ${tone} 88%, #fff), ${tone} 48%, color-mix(in srgb, ${tone} 91%, #000))`,
    boxShadow: `0 14px 28px -16px ${memberTint(tone, 85)}, inset 0 1.5px 0 rgba(255,255,255,.4)`,
  };
}

/* ── The picture, and a timer you can see ─────────────────────────────────── */

/** Timers that are running, by step — they keep going when the screen is closed and opened. */
const running = new Map<string, { start: number; ms: number }>();

function StepPicture({
  step,
  tone,
  id,
  minutes,
  sound,
  small,
  dense,
  hear,
  clock,
  onSpeak,
}: {
  step: KioskStep;
  tone: string;
  id: string;
  clock: FocusClock | null;
  minutes: number | null;
  sound: boolean;
  small: boolean;
  dense: boolean;
  hear: boolean;
  onSpeak: () => void;
}) {
  const [t, setT] = useState<{ start: number; ms: number } | null>(() => running.get(id) ?? null);
  const [left, setLeft] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [img, setImg] = useState(true);
  useEffect(() => {
    if (!t) return;
    const beat = () => {
      const l = t.start + t.ms - Date.now();
      if (l <= 0) {
        running.delete(id);
        setT(null);
        setLeft(null);
        setOver(true);
        if (l > -4000) play("bell", sound, 0.9);
      } else setLeft(Math.ceil(l / 1000));
    };
    beat();
    const iv = window.setInterval(beat, 500);
    return () => window.clearInterval(iv);
  }, [t, id, sound]);
  const start = () => {
    const v = { start: stamp(), ms: (minutes ?? 1) * 60_000 };
    running.set(id, v);
    setOver(false);
    setT(v);
    feedback("select", { sound });
  };
  const photo = step.photo_url && img ? step.photo_url : null;
  // ADHD support: the step's own time, running by itself (nothing to start, nothing to stop).
  const tickNow = useClock(!!clock, 1000);
  const share = clock ? clockShare(clock, tickNow) : null;
  return (
    <div className="now-picbtn relative inline-flex flex-col items-center">
      <button
        type="button"
        onClick={onSpeak}
        aria-label={`Hear: ${step.label}`}
        className={cn("now-pic step-float", small && "now-pic--small")}
        style={{ background: `radial-gradient(circle at 50% 34%, ${memberTint(tone, 14)}, ${memberTint(tone, 26)})` }}
      >
        {clock && share != null && (
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="47" fill="none" stroke={clock.waiting ? "color-mix(in srgb, var(--k-beacon) 62%, transparent)" : memberTint(tone, 30)} strokeWidth="5" style={{ transition: "stroke 900ms var(--ease-tide)" }} />
            <circle cx="50" cy="50" r="47" fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ strokeDashoffset: 1 - share, opacity: share > 0.004 ? 1 : 0, transition: "stroke-dashoffset 1s linear, opacity 600ms var(--ease-tide)" }} />
          </svg>
        )}
        {t && !clock && (
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="47" fill="none" stroke={memberTint(tone, 30)} strokeWidth="5" />
            <circle
              cx="50"
              cy="50"
              r="47"
              fill="none"
              stroke={tone}
              strokeWidth="5"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="1"
              style={{ strokeDashoffset: left == null ? 0 : 1 - left / (t.ms / 1000), transition: "stroke-dashoffset 1s linear" }}
            />
          </svg>
        )}
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" draggable={false} onError={() => setImg(false)} className="h-[86%] w-[86%] rounded-full object-cover" />
        ) : (
          <span className="now-pic-face">
            <StepPic e={step.icon} />
          </span>
        )}
        {hear && (
          <span className="now-hear" aria-hidden>
            <Volume2 className="h-[46%] w-[46%]" strokeWidth={2.4} />
          </span>
        )}
      </button>
      {clock && (
        <span
          key={clock.waiting ? "ask" : "go"}
          className="now-timer tide-fade"
          role="status"
          style={
            clock.waiting
              ? { color: "var(--k-text)", boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--k-beacon) 70%, transparent), 0 6px 16px -10px color-mix(in srgb, var(--k-beacon) 80%, transparent)" }
              : { color: memberInk(tone, 55), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, 45)}, 0 6px 16px -10px ${memberTint(tone, 80)}` }
          }
        >
          {clock.waiting ? (
            <>
              <BellRing className="h-4 w-4 text-kbeacon" strokeWidth={2.4} /> {dense ? "Still on it?" : "Still doing this?"}
            </>
          ) : (
            <>
              <Timer className="h-4 w-4" strokeWidth={2.4} /> <span className="tabular-nums">{clockWords(clock, tickNow)}</span>
            </>
          )}
        </span>
      )}
      {minutes != null && !clock && (
        <button
          type="button"
          onClick={() => {
            if (!t) start();
          }}
          className="now-timer"
          style={{ color: memberInk(tone, 55), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, 45)}, 0 6px 16px -10px ${memberTint(tone, 80)}` }}
        >
          <Timer className="h-4 w-4" strokeWidth={2.4} />
          {left != null ? (
            <span className="tabular-nums">{left >= 600 ? `${Math.ceil(left / 60)} min left` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</span>
          ) : over ? (
            dense ? "Time!" : "Time! Nice job"
          ) : dense ? (
            `${minutes} min`
          ) : (
            `Start ${minutes} min`
          )}
        </button>
      )}
    </div>
  );
}

/** "Oops" — there while a tick can still be taken back; the line along the bottom is the time left. */
export function UndoPill({ id, tone, onClick }: { id: string; tone: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="tide-fade relative flex min-h-11 shrink-0 items-center gap-1.5 overflow-hidden rounded-full bg-kraise px-3.5 text-[14px] font-bold text-ktext">
      <Undo2 className="h-4 w-4" /> Undo
      <span key={id} className="undo-drain absolute inset-x-0 bottom-0 h-[3px]" style={{ background: tone, "--undo-ms": `${UNDO_MS}ms` } as CSSProperties} />
    </button>
  );
}

/** The step just finished: its check draws itself, lights drift up, and it lifts away while the
 *  next one floats in. */
export function StepLeaving({ icon, label, tone, count, spread }: { icon: string | null; label: string; tone: string; count: number; spread: number }) {
  return (
    <div className="step-out pointer-events-none absolute inset-0 z-10" aria-hidden>
      <div className="now-step">
        <div className="now-words">
          <span className="now-picbtn">
            <span className="now-pic" style={{ background: memberTint(tone, 26) }}>
              <span className="now-pic-face opacity-25">
                <StepPic e={icon} />
              </span>
              <DrawCheck className="now-check absolute inset-[20%]" strokeWidth={2.8} />
              <span className="absolute inset-0">
                <Confetti count={count} spread={spread} accent={tone} />
              </span>
            </span>
          </span>
          <div className="now-text">
            <p className="now-label font-display font-extrabold tracking-tight text-ktext">{label}</p>
          </div>
        </div>
        <div className="now-ctl">
          <div className="now-go" />
        </div>
      </div>
    </div>
  );
}
