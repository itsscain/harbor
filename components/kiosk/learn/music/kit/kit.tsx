"use client";

import { useId, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { CheckCircle2, Circle, Ear, Play, Square, VolumeX } from "lucide-react";
import { cn } from "@/lib/cn";
import { onColor } from "@/lib/kiosk/colors";
import type { DrumId, InstId } from "@/lib/learn/mus/types";
import { LETTERS, NATURAL_PC, noteColor, pcOf, solfege, spell } from "@/lib/learn/mus/theory";
import { soundName } from "@/lib/learn/mus/catalog";
import { musicAudible, playDrum, playNote } from "@/lib/learn/mus/synth";
import { artUrl } from "../../art/pen";
import { instArt } from "../art/instruments";
import { Glyph } from "../../art/Glyph";
import { pieceFace } from "../../kit";
import { useBox } from "../../../fx/useBox";
import { useTapGuard } from "./layout";

// The music kit: the big play button, a drum to tap, a piano you can glide across with several
// fingers, colored bells, the solfège ladder, pulsing beats and instrument pictures. Pads play
// their own sound the instant a finger lands (no waiting for the finger to lift).

/** The light a note, a beat or a key gives off while it sounds: the same everywhere in Music. */
export const SOUNDING = "0 0 0 3px #fffdf8, 0 0 22px rgba(232, 95, 166, 0.62)";

/** The room that's left on a page that fits the screen (.l-page--fit): what's inside is told how tall
 *  it may be. `min` is what it needs at least; past that the page scrolls instead of squeezing it. */
export function Fill({ min, children }: { min: number; children: (h: number) => ReactNode }) {
  const [ref, box] = useBox();
  return (
    <div className="relative flex-1" style={{ minHeight: min }}>
      <div ref={ref} className="absolute inset-0 flex flex-col justify-center">
        {children(box?.h ?? min)}
      </div>
    </div>
  );
}

// ── What every music screen says and shows the same way ─────────────────────────────────────
/** What the lesson says back: one paper note, edged in how it went. `beside` = to the left of the
 *  button it's about, so that button never moves under a finger. */
export function Remark({ tone, beside, className, children }: { tone?: "good" | "bad" | "tip"; beside?: boolean; className?: string; children: ReactNode }) {
  return (
    <span role="status" data-tone={tone} className={cn("l-note l-paper l-remark l-pop-in", beside && "l-remark--beside", className)}>
      {children}
    </span>
  );
}
/** Whose turn it is: "Listen…", or "Your turn". */
export function Turn({ go, className, children }: { go?: boolean; className?: string; children: ReactNode }) {
  return (
    <span data-go={go || undefined} className={cn("l-turn", go && "l-pop-in", className)}>
      {!go && <Ear className="h-5 w-5" strokeWidth={2.4} aria-hidden />}
      {children}
    </span>
  );
}
/** A quiet line of help (what to tap, how many are done). */
export function Tip({ beside, className, children }: { beside?: boolean; className?: string; children: ReactNode }) {
  return <span className={cn("l-tip", beside && "l-tip--beside", className)}>{children}</span>;
}
/** "Try 2 of 3", to the right of the button it belongs to. */
export function Tries({ at, of }: { at: number; of: number }) {
  return (
    <span className="l-tries">
      Try {at} of {of}
    </span>
  );
}
/** The words under a round button. */
export function Under({ children }: { children: ReactNode }) {
  return <span className="l-under">{children}</span>;
}
/** The round button that plays the music to copy (an ear, so it's never mistaken for "play mine"). */
export function EarButton({ on, onClick, disabled, size, pulse, label }: { on: boolean; onClick: () => void; disabled?: boolean; size: number; pulse?: boolean; label: string }) {
  return (
    <button type="button" aria-label={on ? "Stop" : label} onClick={onClick} disabled={disabled} className={cn("l-round", pulse && !on && "l-pulse")} style={{ width: size, height: size, "--f": "#7a5fe6" } as CSSProperties}>
      {on && <span className="l-hear-ring pointer-events-none absolute inset-0 rounded-full" aria-hidden />}
      <Ear className={cn(on && "l-hear-wiggle")} style={{ width: size * 0.46, height: size * 0.46 }} strokeWidth={2.3} />
    </button>
  );
}
/** Over a board that waits until its music has been heard once: the board shows through, softly. */
export function HearFirst({ on, dark, onClick, label, children }: { on: boolean; dark?: boolean; onClick?: () => void; label: string; children: ReactNode }) {
  const words = (
    <span className="l-hearfirst__pill l-pop-in">
      <Ear className={cn("h-7 w-7", on && "l-hear-wiggle")} strokeWidth={2.4} aria-hidden />
      {on ? "Listen…" : children}
    </span>
  );
  if (!onClick) return <div className="l-hearfirst pointer-events-none" data-dark={dark || undefined}>{words}</div>;
  return (
    <button type="button" onClick={onClick} className="l-hearfirst" data-dark={dark || undefined} aria-label={label}>
      {words}
    </button>
  );
}
/** A rule that ticks itself as the music comes right (tap it to hear it read). */
export function RuleChip({ ok, bad, onClick, className, children }: { ok: boolean; bad?: boolean; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} data-ok={ok || undefined} data-bad={bad || undefined} className={cn("l-paper l-rulechip", bad && "l-shake", className)}>
      {ok ? <CheckCircle2 key="y" className="l-pop-in l-rulechip__mark" strokeWidth={2.5} aria-hidden /> : <Circle className="l-rulechip__mark" strokeWidth={2.2} aria-hidden />}
      {children}
    </button>
  );
}

// ── Play button ──────────────────────────────────────────────────────────────────────────────
export function PlayButton({ playing, onClick, size = 96, label, tone = "pink", className, pulse, asleep }: { asleep?: boolean; playing: boolean; onClick: () => void; size?: number; label?: string; tone?: "pink" | "blue" | "green" | "violet"; className?: string; pulse?: boolean }) {
  const fill = { pink: "#d64a92", blue: "#2f86d0", green: "#23a46c", violet: "#7a5fe6" }[tone];
  // A double tap would start the music and stop it again at once.
  const ok = useTapGuard();
  return (
    <button
      type="button"
      aria-label={playing ? "Stop" : (label ?? "Play")}
      onClick={() => ok() && onClick()}
      data-asleep={asleep || undefined}
      className={cn("l-round", pulse && !playing && "l-pulse", className)}
      style={{ width: size, height: size, "--f": fill } as CSSProperties}
    >
      {playing && <span className="l-hear-ring pointer-events-none absolute inset-0 rounded-full" aria-hidden />}
      {playing ? (
        <span className="flex items-end gap-[6%]" style={{ height: size * 0.34 }} aria-hidden>
          {[0, 1, 2, 3].map((k) => (
            <span key={k} className="m-eq w-[7%] min-w-[5px] rounded-full bg-white" style={{ animationDelay: `${k * 0.13}s`, height: "100%" }} />
          ))}
        </span>
      ) : (
        <Play style={{ width: size * 0.42, height: size * 0.42, marginLeft: size * 0.06 }} fill="currentColor" strokeWidth={0} />
      )}
      {label && <span className="l-under pointer-events-none absolute -bottom-7">{label}</span>}
    </button>
  );
}
/** A small round play/stop for an answer (it sits BESIDE the answer, never on it). */
export function MiniPlay({ playing, onClick, size = 60 }: { playing: boolean; onClick: () => void; size?: number }) {
  const ok = useTapGuard();
  return (
    <button
      type="button"
      aria-label={playing ? "Stop" : "Play this one"}
      onClick={(e) => {
        e.stopPropagation();
        if (ok()) onClick();
      }}
      className="l-round"
      style={{ width: size, height: size, "--f": playing ? "#b03572" : "#d64a92" } as CSSProperties}
    >
      {playing && <span className="l-hear-ring pointer-events-none absolute inset-0 rounded-full" aria-hidden />}
      {playing ? <Square style={{ width: size * 0.34, height: size * 0.34 }} fill="currentColor" strokeWidth={0} /> : <Play style={{ width: size * 0.4, height: size * 0.4, marginLeft: size * 0.05 }} fill="currentColor" strokeWidth={0} />}
    </button>
  );
}

/** Shown in music activities when the wall's sound is off. */
export function SoundOffNote() {
  if (musicAudible()) return null;
  return (
    <div className="l-paper flex items-center gap-2 rounded-full px-5 py-2 font-display text-base font-bold text-[var(--l-coral-ink)]">
      <VolumeX className="h-5 w-5" strokeWidth={2.4} /> Sound is off. Ask a grown-up to turn it on for Music.
    </div>
  );
}

// ── Drum ─────────────────────────────────────────────────────────────────────────────────────
/** A big drum to tap. Plays `drum` the moment a finger lands and reports the tap (with its event,
 *  for exact timing). `glow` pulses it (the beat scaffold). */
export function DrumPad({ drum = "bongo", onHit, size = 220, disabled, glow, color = "#ff7363", label }: { drum?: DrumId; onHit?: (e: RPointerEvent<HTMLButtonElement>) => void; size?: number; disabled?: boolean; glow?: boolean; color?: string; label?: string }) {
  const [hit, setHit] = useState(0);
  const uid = useId().replace(/:/g, "");
  return (
    <button
      type="button"
      aria-label={label ?? "Tap the drum"}
      disabled={disabled}
      onPointerDown={(e) => {
        if (disabled) return;
        playDrum(drum, 0.95);
        setHit((h) => h + 1);
        onHit?.(e);
      }}
      className={cn("relative shrink-0 touch-none select-none rounded-full transition-[filter,opacity]", disabled && "opacity-60 saturate-50")}
      style={{ width: size, height: size * 0.92 }}
    >
      {glow && <span className="m-beat-glow pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[116%] -translate-x-1/2 -translate-y-1/2 rounded-full" aria-hidden />}
      <svg key={hit} viewBox="0 0 200 184" className={cn("h-full w-full drop-shadow-[0_10px_8px_rgba(0,40,80,0.25)]", hit > 0 && "m-drum-hit")} aria-hidden>
        <defs>
          <linearGradient id={`${uid}s`} x1="0" x2="1">
            <stop offset="0" stopColor={color} />
            <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="1" stopColor={color} />
          </linearGradient>
          <radialGradient id={`${uid}h`} cx="0.4" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e9eef5" />
          </radialGradient>
        </defs>
        <path d="M20 62 L20 132 Q100 186 180 132 L180 62 Z" fill={color} stroke="#2a2f45" strokeWidth="5" strokeLinejoin="round" />
        <path d="M20 62 L20 132 Q100 186 180 132 L180 62 Z" fill={`url(#${uid}s)`} opacity="0.5" />
        {[40, 70, 100, 130, 160].map((x) => (
          <path key={x} d={`M${x} ${x === 100 ? 100 : 92} L${x === 100 ? 100 : x < 100 ? x + 8 : x - 8} ${x === 100 ? 158 : 150}`} stroke="#ffd25a" strokeWidth="5" strokeLinecap="round" />
        ))}
        <ellipse cx="100" cy="62" rx="80" ry="34" fill={`url(#${uid}h)`} stroke="#2a2f45" strokeWidth="5" />
        <ellipse cx="78" cy="52" rx="26" ry="9" fill="#ffffff" opacity="0.9" />
        <path d="M24 74 Q100 112 176 74" stroke="#2a2f45" strokeWidth="4" fill="none" opacity="0.35" />
      </svg>
      {hit > 0 && <span key={`r${hit}`} className="m-ripple pointer-events-none absolute left-1/2 top-[34%] h-[40%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-[6px] border-white/80" aria-hidden />}
    </button>
  );
}

// ── Piano keyboard ───────────────────────────────────────────────────────────────────────────
const isBlack = (m: number) => !NATURAL_PC.includes(pcOf(m));
/**
 * A piano from `lo` to `hi`. Several fingers at once; slide a finger to glide (glissando). Each key
 * plays as it's pressed. `lit` keys glow in their note color (a hint or what's playing), `held`
 * keys look pressed (a chord being built), `marks` label keys.
 */
export function Keyboard({
  lo,
  hi,
  onPress,
  inst = "piano",
  lit = [],
  held = [],
  labels = "none",
  tonic = 60,
  marks,
  height = 220,
  disabled,
  wrong = [],
  className,
}: {
  lo: number;
  hi: number;
  onPress?: (midi: number) => void;
  inst?: InstId;
  lit?: number[];
  held?: number[];
  labels?: "letters" | "solfege" | "none";
  tonic?: number;
  marks?: Record<number, string>;
  height?: number;
  disabled?: boolean;
  wrong?: number[];
  className?: string;
}) {
  const whites: number[] = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
  const W = 100 / whites.length;
  const ref = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, number>());
  const [down, setDown] = useState<number[]>([]);
  const keyAt = (x: number, y: number): number | null => {
    const el = ref.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const fx = (x - r.left) / r.width;
    const fy = (y - r.top) / r.height;
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
    const wi = Math.min(whites.length - 1, Math.floor(fx * whites.length));
    if (fy < 0.62) {
      // Black keys sit over the boundary between whites.
      for (const m of [whites[wi] + 1, whites[wi] - 1]) {
        if (m < lo || m > hi || !isBlack(m)) continue;
        const left = m > whites[wi] ? (wi + 1) * W : wi * W;
        const cx = left / 100;
        if (Math.abs(fx - cx) < (W * 0.32) / 100) return m;
      }
    }
    return whites[wi];
  };
  const press = (id: number, m: number | null) => {
    const prev = fingers.current.get(id);
    if (m === prev) return;
    if (m === null) {
      fingers.current.delete(id);
    } else {
      fingers.current.set(id, m);
      playNote(inst, m, 0.9, 0.85);
      onPress?.(m);
    }
    setDown([...fingers.current.values()]);
  };
  const label = (m: number) => (marks?.[m] ? marks[m] : labels === "letters" ? LETTERS[spell(m).letter] + (isBlack(m) ? "♯" : "") : labels === "solfege" ? solfege(m, tonic, false) : "");
  return (
    <div
      ref={ref}
      className={cn("relative w-full touch-none select-none overflow-hidden rounded-b-[18px] rounded-t-[10px] p-1.5 pt-2", disabled && "pointer-events-none opacity-60", className)}
      style={{ height, background: "linear-gradient(180deg, #27344e, #10182a 22px)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.16), 0 20px 34px -20px rgba(0,0,0,0.85)" }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        press(e.pointerId, keyAt(e.clientX, e.clientY));
      }}
      onPointerMove={(e) => {
        if (fingers.current.has(e.pointerId)) press(e.pointerId, keyAt(e.clientX, e.clientY));
      }}
      onPointerUp={(e) => press(e.pointerId, null)}
      onPointerCancel={(e) => press(e.pointerId, null)}
      role="group"
      aria-label="Piano keyboard"
    >
      <div className="relative h-full w-full">
        {whites.map((m, i) => {
          const on = down.includes(m) || held.includes(m);
          const glow = lit.includes(m);
          const bad = wrong.includes(m);
          return (
            <div
              key={m}
              className={cn("absolute bottom-0 top-0 rounded-b-[12px] border-x border-[rgba(19,35,58,0.2)] transition-[transform,background] duration-75", on ? "translate-y-[2px]" : "")}
              style={{ left: `${i * W}%`, width: `${W}%`, background: bad ? "#fbd5cd" : on ? "linear-gradient(180deg,#cfd9e8,#e4ebf5)" : glow ? `linear-gradient(180deg,#fffdf9 40%, ${noteColor(m)}aa)` : "linear-gradient(180deg,#dcd8cf,#fffefb 9%,#fbf9f4 86%,#ece8df)", boxShadow: on ? "inset 0 6px 10px -6px rgba(19,35,58,0.4)" : "inset 0 -5px 0 -1px rgba(19,35,58,0.1)" }}
            >
              {glow && <span className="m-key-glow absolute inset-x-[18%] bottom-[14%] top-[66%] rounded-full" style={{ background: noteColor(m) }} />}
              {label(m) && <span className="absolute inset-x-0 bottom-[6%] text-center font-display text-[min(2.2vw,20px)] font-extrabold" style={{ color: "#13233a" }}>{label(m)}</span>}
            </div>
          );
        })}
        {whites.map((m, i) => {
          const b = m + 1;
          if (b > hi || !isBlack(b)) return null;
          const on = down.includes(b) || held.includes(b);
          const glow = lit.includes(b);
          const bad = wrong.includes(b);
          return (
            <div
              key={b}
              className="absolute top-0 z-[2] rounded-b-[8px] transition-transform duration-75"
              style={{ left: `${(i + 1) * W - W * 0.31}%`, width: `${W * 0.62}%`, height: "60%", background: bad ? "#f57a67" : glow ? noteColor(b) : on ? "#3a4763" : "linear-gradient(90deg,#0d1422,#2b364e 22%,#1a2235 78%,#0b111d)", boxShadow: on ? "inset 0 -2px 0 rgba(255,255,255,0.15)" : "inset 0 -7px 0 -1px rgba(255,255,255,0.13), 0 5px 7px -2px rgba(0,0,0,0.5)", transform: on ? "translateY(2px)" : undefined }}
            >
              {label(b) && labels !== "letters" && <span className="absolute inset-x-0 bottom-[8%] text-center font-display text-[min(1.6vw,14px)] font-extrabold text-white">{label(b)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Bells ────────────────────────────────────────────────────────────────────────────────────
/** Colored bells, low (big) to high (small). Each rings as it's tapped. */
export function Bells({ pitches, onPress, inst = "bells", labels = "solfege", tonic = 60, lit = [], height = 240, disabled, wrong = [], className }: { pitches: number[]; onPress?: (m: number) => void; inst?: InstId; labels?: "solfege" | "letters" | "colors" | "none"; tonic?: number; lit?: number[]; height?: number; disabled?: boolean; wrong?: number[]; className?: string }) {
  const [ring, setRing] = useState<{ m: number; k: number } | null>(null);
  const n = pitches.length;
  return (
    <div className={cn("flex w-full items-end justify-center gap-[1.6%] touch-none select-none", disabled && "pointer-events-none opacity-60", className)} style={{ height }} role="group" aria-label="Bells">
      {pitches.map((m, i) => {
        const h = 100 - (i / Math.max(1, n - 1)) * 34;
        const on = ring?.m === m;
        const glow = lit.includes(m);
        const bad = wrong.includes(m);
        const c = noteColor(m);
        const text = labels === "solfege" ? solfege(m, tonic, false) : labels === "letters" ? LETTERS[spell(m).letter] + (isBlack(m) ? "♯" : "") : "";
        return (
          <button
            key={m}
            type="button"
            aria-label={text || `Bell ${i + 1}`}
            onPointerDown={(e) => {
              e.preventDefault();
              playNote(inst, m, 1.2, 0.9);
              setRing((r) => ({ m, k: (r?.k ?? 0) + 1 }));
              onPress?.(m);
            }}
            className={cn("relative flex min-w-0 flex-1 flex-col items-center justify-end rounded-[22px] pb-3 transition-transform duration-75", on && "translate-y-1", glow && "m-bell-glow")}
            style={{ ...pieceFace(bad ? "#fbd5cd" : c), height: `${h}%`, maxWidth: 120 }}
          >
            <span className="absolute left-1/2 top-[10%] h-[9%] w-[22%] -translate-x-1/2 rounded-full bg-white/60" aria-hidden />
            <span className="absolute left-1/2 top-[44%] aspect-square w-[min(15%,15px)] -translate-x-1/2 rounded-full bg-[rgba(12,20,38,0.28)] shadow-[inset_0_1.5px_2px_rgba(12,20,38,0.45),0_1px_0_rgba(255,255,255,0.4)]" aria-hidden />
            {on && <span key={ring?.k} className="m-ripple pointer-events-none absolute inset-[-8%] rounded-[26px] border-[5px] border-white/80" aria-hidden />}
            {text && <span className="relative font-display text-[min(3.4vw,28px)] font-extrabold" style={{ color: bad ? "#13233a" : onColor(c) }}>{text}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** The rungs between the notes a child knows, so a jump looks like a jump: the major scale's steps. */
const SCALE_STEPS = [0, 2, 4, 5, 7, 9, 11];
/** The solfège ladder: two rails, a rung per step of the scale, and the notes in play as bright rungs you can
 *  read. `lit` ones wear their full color, the one sounding (`active`) glows. */
export function Ladder({ tonic, steps, lit = [], active = null, height = 260, onPress }: { tonic: number; steps: number[]; lit?: number[]; active?: number | null; height?: number; onPress?: (semis: number) => void }) {
  const notes = [...new Set(steps)].sort((a, b) => a - b);
  const lo = notes[0] ?? 0;
  const hi = notes[notes.length - 1] ?? 12;
  // (A tune in minor has steps of its own: then only its notes are rungs.)
  const major = notes.every((s) => SCALE_STEPS.includes(((s % 12) + 12) % 12));
  const rungs = major ? Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).filter((s) => SCALE_STEPS.includes(((s % 12) + 12) % 12)) : notes;
  // Room for each: a rung that's only passed takes less of the height than one with a name on it.
  const quiet = rungs.length - notes.length;
  const gap = Math.min(10, height / (rungs.length * 5));
  const bar = Math.min(54, (height - gap * (rungs.length + 1) - quiet * 8) / Math.max(1, notes.length));
  const type = Math.max(14, Math.min(24, bar * 0.6));
  return (
    <div className="relative flex w-[300px] max-w-full flex-col-reverse justify-center" style={{ height, gap }} role="img" aria-label="Solfège ladder">
      {["left-[15%]", "right-[15%]"].map((at) => (
        <span key={at} className={cn("absolute inset-y-0 w-[9px] rounded-full bg-[#dcd5c6] shadow-[inset_0_0_0_1px_rgba(19,35,58,0.1)]", at)} aria-hidden />
      ))}
      {rungs.map((s) => {
        if (!notes.includes(s)) return <span key={s} className="relative mx-auto h-2 w-[66%] shrink-0 rounded-full bg-[#dcd5c6]" aria-hidden />;
        const on = active === s;
        const glow = lit.includes(s) || on;
        const c = noteColor(tonic + s);
        return (
          <button
            key={s}
            type="button"
            disabled={!onPress}
            onPointerDown={() => onPress?.(s)}
            className={cn("relative mx-auto flex w-[84%] shrink-0 items-center justify-center rounded-[14px] font-display font-extrabold leading-none transition-transform duration-100", on && "scale-[1.07]")}
            style={{ ...pieceFace(glow ? c : `color-mix(in srgb, ${c} 40%, #ffffff)`), height: bar, fontSize: type, color: glow ? onColor(c) : "#13233a", ...(on ? { boxShadow: SOUNDING } : null) }}
          >
            {solfege(tonic + s, tonic)}
          </button>
        );
      })}
    </div>
  );
}

// ── Beats ────────────────────────────────────────────────────────────────────────────────────
export function BeatDots({ n, beat, accent = [], icon, size = 64 }: { n: number; beat?: number | null; accent?: number[]; icon?: string; size?: number }) {
  const cur = beat !== null && beat !== undefined && beat >= 0 ? Math.floor(beat + 1e-6) % n : -1;
  return (
    <div className="flex items-center justify-center gap-3" role="img" aria-label={`${n} beats`}>
      {Array.from({ length: n }, (_, k) => {
        const on = k === cur;
        const big = accent.includes(k);
        const s = size * (big ? 1.18 : 1);
        return (
          <span key={k} className={cn("flex items-center justify-center transition-transform duration-100", on && "scale-125")} style={{ width: s, height: s }}>
            {icon ? (
              <Glyph e={icon} size={s} className={cn("transition-[filter] duration-100", !on && "opacity-80 saturate-[0.7]")} />
            ) : (
              <span className="block h-full w-full rounded-full" style={{ background: on ? "var(--l-pink)" : big ? "color-mix(in srgb, var(--l-pink) 46%, #ffffff)" : "color-mix(in srgb, var(--l-pink) 20%, #ffffff)", boxShadow: on ? "0 0 0 2.5px var(--l-pink-edge), 0 0 18px rgba(232,95,166,0.6)" : "inset 0 0 0 2px color-mix(in srgb, var(--l-pink-edge) 46%, transparent), inset 0 1.5px 0 rgba(255,255,255,0.8)" }} />
            )}
          </span>
        );
      })}
    </div>
  );
}

// ── Instrument pictures ──────────────────────────────────────────────────────────────────────
const FALLBACK: Record<string, string> = { piano: "🎹", guitar: "🎸", violin: "🎻", trumpet: "🎺", kick: "🥁", snare: "🥁", bells: "🔔", synth: "🎛️", choir: "🎤", horn: "📯" };
export function InstrumentPic({ id, size = 96, className, label }: { id: InstId | DrumId | string; size?: number; className?: string; label?: boolean }) {
  const art = instArt(id);
  const pic = art ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={artUrl(art)} alt="" draggable={false} className={cn("pointer-events-none select-none", className)} style={{ width: size, height: size }} />
  ) : (
    <Glyph e={FALLBACK[id] ?? "🎵"} size={size} className={className} />
  );
  if (!label) return pic;
  let name = id as string;
  try {
    name = soundName(id as InstId);
  } catch {
    /* extras have no catalog name */
  }
  return (
    <span className="inline-flex flex-col items-center gap-1">
      {pic}
      <span className="font-display text-base font-extrabold text-[var(--l-ink)]">{name}</span>
    </span>
  );
}

/** A labeled row of pictures/badges. */
export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center justify-center gap-4", className)}>{children}</div>;
}
