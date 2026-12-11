"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarHeart, ChevronRight, Clock, Gamepad2, Moon, Star, Waves } from "lucide-react";
import type { KioskChild, KioskChore, KioskStep } from "@/lib/kiosk/types";
import { memberTint } from "@/lib/kiosk/colors";
import { ChildAvatar } from "../ChildAvatar";
import { Confetti } from "../Confetti";
import { Pressable } from "../Pressable";
import { StepPic } from "../StepPic";
import { DrawCheck } from "../fx/DrawCheck";
import { Ring } from "../fx/Ring";
import { Rolling } from "../fx/Rolling";
import { solidFill } from "../step/StepStage";

/* What the big card shows when there isn't a step to do: finished, not yet, nothing here. They
   sit in the same frame as a step (`.now-step`), so the card never jumps. */

function Moment({ tone, delay = 0, pic, title, line, glow = false, onPic, picLabel, children }: { tone: string; delay?: number; pic: ReactNode; title: ReactNode; line?: ReactNode; glow?: boolean; onPic?: () => void; picLabel?: string; children?: ReactNode }) {
  const face = (
    <span className="now-pic" style={{ background: `radial-gradient(circle at 50% 34%, ${memberTint(tone, 14)}, ${memberTint(tone, 26)})` }}>
      {pic}
    </span>
  );
  return (
    <div className="step-in now-step relative" style={{ animationDelay: `${delay}ms` }}>
      {glow && (
        <span
          className="sunrise pointer-events-none absolute left-1/2 top-[-10%] aspect-square h-[120%] rounded-full"
          style={{ background: `radial-gradient(circle, ${memberTint(tone, 30)}, transparent 64%)`, animationDelay: `${delay}ms` }}
          aria-hidden
        />
      )}
      <div className="now-words">
        <span className="now-picbtn relative">
          {onPic ? (
            <button type="button" onClick={onPic} aria-label={picLabel} className="rounded-full">
              {face}
            </button>
          ) : (
            face
          )}
        </span>
        <div className="now-text relative">
          <h2 className="now-label font-display font-extrabold tracking-tight text-ktext">{title}</h2>
          {line && <p className="now-hint font-medium text-kmute">{line}</p>}
        </div>
      </div>
      <div className="now-ctl relative">{children}</div>
    </div>
  );
}

/** A few chores still to do, as big friendly tiles. */
function ChoreTiles({ chores, tone, onChore }: { chores: KioskChore[]; tone: string; onChore: (c: KioskChore) => void }) {
  if (chores.length === 0) return null;
  return (
    <div className={chores.length === 1 ? "grid grid-cols-1 gap-2.5" : "grid grid-cols-2 gap-2.5"}>
      {chores.slice(0, 4).map((c) => (
        <Pressable
          key={c.id}
          haptics
          onClick={() => onChore(c)}
          className="now-part flex items-center gap-2.5 rounded-2xl px-3 text-left font-display font-bold text-ktext"
          style={{ background: memberTint(tone, 14), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, 34)}` }}
        >
          <StepPic e={c.icon ?? "🧹"} className="h-8 w-8 text-[24px]" />
          <span className="line-clamp-2 min-w-0 flex-1 leading-tight">{c.title}</span>
          {c.points > 0 && (
            <span className="flex shrink-0 items-center gap-0.5 text-[15px] text-kbeacon">
              <Star className="h-4 w-4 fill-current" /> {c.points}
            </span>
          )}
        </Pressable>
      ))}
    </div>
  );
}

/** Everything that had to happen has happened. */
export function KidFinished({
  tone,
  delay,
  grounded,
  treat,
  chores,
  encouragement,
  onTreat,
  onPlay,
  onChore,
}: {
  tone: string;
  delay: number;
  grounded: boolean;
  /** Only fun is left in the routine ("Free time!"). */
  treat: KioskStep | null;
  chores: KioskChore[];
  encouragement: string | null;
  onTreat: () => void;
  /** Play Time is waiting (everything's done and it hasn't been played today). */
  onPlay: (() => void) | null;
  onChore: (c: KioskChore) => void;
}) {
  return (
    <Moment
      tone={tone}
      delay={delay}
      glow
      pic={
        treat ? (
          <span className="now-pic-face step-float">
            <StepPic e={treat.icon} />
          </span>
        ) : (
          <DrawCheck className="now-check h-[54%] w-[54%]" strokeWidth={2.6} />
        )
      }
      title={treat ? treat.label : "All done!"}
      line={treat ? "Everything else is done. You earned it!" : grounded ? "That's how you show you're ready." : onPlay ? "You finished everything. Time to play!" : chores.length > 0 ? "These are next, whenever you're ready." : (encouragement ?? "Everything's finished. Nice work.")}
    >
      {treat ? (
        <Pressable haptics onClick={onTreat} className="now-go flex w-full items-center justify-center rounded-[22px] font-display font-extrabold" style={solidFill(tone)}>
          Let&apos;s go!
        </Pressable>
      ) : onPlay ? (
        <Pressable haptics onClick={onPlay} className="now-go flex w-full items-center justify-center gap-3 rounded-[22px] font-display font-extrabold" style={solidFill("#f0b03c")}>
          <Gamepad2 className="h-[1.2em] w-[1.2em]" /> Play time!
        </Pressable>
      ) : (
        <ChoreTiles chores={chores} tone={tone} onChore={onChore} />
      )}
    </Moment>
  );
}

/** Not time for it yet — when it is, and something nice to do until then. */
export function KidResting({ tone, name, when, inText, night, chores, onChore, onSpeak, onCalm }: { tone: string; name: string; when: string | null; inText: string | null; night: boolean; chores: KioskChore[]; onChore: (c: KioskChore) => void; onSpeak: () => void; onCalm: () => void }) {
  const Icon = night ? Moon : Clock;
  return (
    <Moment
      tone={tone}
      onPic={onSpeak}
      picLabel={`Hear: ${name}`}
      pic={<Icon className="step-float h-[42%] w-[42%]" style={{ color: "var(--tone-ink)" }} strokeWidth={1.8} />}
      title={name}
      line={[when, inText].filter(Boolean).join(" · ") || "A little later"}
    >
      {chores.length > 0 ? (
        <>
          <p className="mb-2 text-[15px] font-semibold text-kmute">Until then</p>
          <ChoreTiles chores={chores} tone={tone} onChore={onChore} />
        </>
      ) : (
        <Pressable haptics fx="break" onClick={onCalm} className="kiosk-tap inline-flex items-center gap-2 rounded-full px-6 text-[17px] font-bold text-ktext" style={{ background: memberTint(tone, 16), minHeight: 56 }}>
          <Waves className="h-5 w-5" style={{ color: "var(--tone-ink)" }} /> Take a calm break
        </Pressable>
      )}
    </Moment>
  );
}

/** Nothing has been set up for this kid yet. */
export function KidEmpty({ tone, name }: { tone: string; name: string }) {
  return (
    <Moment
      tone={tone}
      pic={<CalendarHeart className="h-[42%] w-[42%]" style={{ color: "var(--tone-ink)" }} strokeWidth={1.8} />}
      title={`A fresh day, ${name}`}
      line="Nothing's set up yet. A grown-up can add routines and chores from their phone."
    />
  );
}

/** The whole routine is finished: the one big moment. It glows, the ring closes around them,
 *  their stars roll up — and it drifts away by itself. */
export function KidArrived({ child, title, stars, tone, count, still, onClose }: { child: KioskChild; title: string; stars: number; tone: string; count: number; still: boolean; onClose: () => void }) {
  const [full, setFull] = useState(false);
  const [out, setOut] = useState(false);
  useEffect(() => {
    const a = window.setTimeout(() => setFull(true), 60);
    const b = window.setTimeout(() => setOut(true), 4000);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  useEffect(() => {
    if (!out) return;
    const t = window.setTimeout(onClose, still ? 0 : 620);
    return () => window.clearTimeout(t);
  }, [out, still, onClose]);
  return (
    <button type="button" onClick={() => setOut(true)} aria-label="Keep going" data-out={out || undefined} className="arrived fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden px-6 text-center" style={{ "--tone": tone } as CSSProperties}>
      <span className="arrived__light" aria-hidden />
      {!still && <Confetti count={count} spread={520} accent={tone} />}
      <span className="tide-in relative" style={{ "--i": 1 } as CSSProperties}>
        <Ring value={full ? 1 : 0.02} size={212} stroke={9} color={tone} track={memberTint(tone, 22)} className="arrived__ring">
          <ChildAvatar child={child} size={178} rounded="rounded-full" />
        </Ring>
      </span>
      <p className="tide-in relative mt-7 font-display text-[clamp(38px,5vw,58px)] font-extrabold leading-none tracking-tight text-white" style={{ "--i": 5 } as CSSProperties}>
        You did it, {child.name.split(/\s+/)[0]}!
      </p>
      <p className="tide-in relative mt-3 text-[21px] font-medium text-white/75" style={{ "--i": 7 } as CSSProperties}>
        {title} is finished
      </p>
      <p className="tide-in relative mt-7 flex items-center gap-2.5 rounded-full bg-white/10 px-6 py-3 font-display text-[24px] font-bold text-[#ffd98a]" style={{ "--i": 9 } as CSSProperties}>
        <Star className="h-6 w-6 fill-current" /> <Rolling value={stars} /> stars
      </p>
      <p className="tide-in relative mt-9 flex items-center gap-1 text-[15px] font-medium text-white/55" style={{ "--i": 12 } as CSSProperties}>
        Tap to keep going <ChevronRight className="h-4 w-4" />
      </p>
    </button>
  );
}
