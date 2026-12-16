"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Volume2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { onColor } from "@/lib/kiosk/colors";
import { partsKey, say, speakingNow, subscribeVoice, type Part } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { ICON_ART, artUrl } from "./tank/art";
import { Glyph } from "./art/Glyph";

// Harbor Learn's building blocks: the button every screen uses (Chunk), the page header, the
// replay-the-voice button, the little marks that go beside a word, star bursts, and a pointer-based
// drag that works with a five-year-old's finger. What they're made of is written at the top of the
// Learn block in app/globals.css.

/** A shell — Harbor Learn's money — drawn the same everywhere shells are counted. */
export function ShellIcon({ size = 22, className }: { size?: number; className?: string }) {
  const h = (size * ICON_ART.shell.h) / ICON_ART.shell.w;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={artUrl(ICON_ART.shell)} alt="" draggable={false} width={size} height={h} className={cn("pointer-events-none inline-block max-w-none shrink-0 select-none", className)} style={{ width: size, height: h }} />;
}

/** What a button or tile is made of (app/globals.css "Harbor Learn — one design system"):
 *  white = PAPER (a thing to read or pick) · glass = a quiet control on the water · ghost = the
 *  lightest touch of glass · the rest = one hue as light (go, right, a subject, a warning). */
export type Tone = "white" | "glass" | "blue" | "green" | "coral" | "gold" | "violet" | "teal" | "orange" | "ghost";

// (Bright fills carry dark ink. Violet is the one that carries white, so it's a step deeper here
// than the token.)
const TONES: Record<Tone, { f: string; e: string; text: string }> = {
  white: { f: "var(--l-paper)", e: "rgba(19,35,58,0.1)", text: "var(--l-paper-ink)" },
  glass: { f: "var(--l-card-2)", e: "rgba(0,0,0,0.28)", text: "var(--l-ink)" },
  blue: { f: "var(--l-blue)", e: "var(--l-blue-edge)", text: "#05233b" },
  green: { f: "var(--l-green)", e: "var(--l-green-edge)", text: "#04301f" },
  coral: { f: "var(--l-coral)", e: "var(--l-coral-edge)", text: "#3d0d06" },
  gold: { f: "var(--l-gold)", e: "var(--l-gold-edge)", text: "#4a3200" },
  violet: { f: "#7a5ff0", e: "var(--l-violet-edge)", text: "#ffffff" },
  teal: { f: "var(--l-teal)", e: "var(--l-teal-edge)", text: "#04302a" },
  orange: { f: "var(--l-orange)", e: "var(--l-orange-edge)", text: "#451f03" },
  ghost: { f: "rgba(255,255,255,0.1)", e: "rgba(0,0,0,0.2)", text: "#edf3fa" },
};

export function toneStyle(tone: Tone, extra?: CSSProperties): CSSProperties {
  const t = TONES[tone];
  return { "--f": t.f, "--e": t.e, color: t.text, ...extra } as CSSProperties;
}

/** "This becomes that", inside a line of words: an arrow that's drawn, never typed. */
export function To({ className }: { className?: string }) {
  return <ArrowRight className={cn("mx-[0.35em] inline-block h-[0.95em] w-[0.95em] align-[-0.12em] opacity-75", className)} strokeWidth={2.8} aria-label="becomes" />;
}

/** Yes or no, beside a word. */
export function YesNo({ yes, className }: { yes: boolean; className?: string }) {
  const Icon = yes ? Check : X;
  return <Icon className={cn("inline-block h-[1em] w-[1em] align-[-0.14em]", className)} strokeWidth={3.4} aria-label={yes ? "yes" : "no"} />;
}

/** A tile or button: lit from above, it gives a little under the finger. */
export function Chunk({
  tone = "white",
  className,
  style,
  children,
  ...rest
}: ComponentProps<"button"> & { tone?: Tone }) {
  return (
    <button type="button" className={cn("l-chunk", tone === "white" && "l-paper", className)} style={toneStyle(tone, style)} {...rest}>
      {children}
    </button>
  );
}

/**
 * The head of every Learn page under the home: the way back, what this place is (its mark in its
 * own hue, its name, one line under it) and, on the right, what belongs to this page (shells, a
 * way to practice). The same on every screen, so a child always finds the way out in one place.
 */
export function LearnHead({ onBack, backLabel = "Back", mark, tone, title, sub, right, sticky = false, className }: { onBack: () => void; /** What the back button does, when "Back" isn't it. */ backLabel?: string; mark?: ReactNode; /** The place's hue (its mark is lit with it). */ tone?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; /** Stays at the top while the page scrolls under it. */ sticky?: boolean; className?: string }) {
  return (
    <header className={cn("l-head", sticky && "l-head--sticky", className)} style={tone ? ({ "--tone": tone } as CSSProperties) : undefined}>
      <button type="button" onClick={onBack} aria-label={backLabel} className="l-pill" data-round>
        <ArrowLeft className="h-6 w-6" strokeWidth={2.6} />
      </button>
      {mark && (
        <span className="l-head__mark" aria-hidden>
          {mark}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="l-head__title">{title}</h1>
        {sub && <p className="l-head__sub">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2.5">{right}</div>}
    </header>
  );
}

/** The face of a piece that wears a color from the data (a note, a chord, a part of a song, a bell): lit from
 *  above, with an edge in a deeper shade of its own color. The same light as a code block, and never a dark outline. */
export const pieceFace = (color: string): CSSProperties => ({
  background: `linear-gradient(180deg, color-mix(in srgb, #ffffff 17%, ${color}), ${color} 62%)`,
  boxShadow: `inset 0 1.5px 0 rgba(255, 255, 255, 0.45), inset 0 -2px 0 color-mix(in srgb, ${color} 74%, #14203a), 0 0 0 1px color-mix(in srgb, ${color} 72%, #14203a), 0 9px 14px -9px rgba(2, 8, 18, 0.6)`,
  color: onColor(color),
});

/** Shows a picture that is only looked at (a map, a drawing) as large as its box allows: up to
 *  `most` times the size it was drawn for, and smaller when the wall is short. */
export function Grow({ children, most = 1.4, least = 0.5, steady = false, className }: { children: ReactNode; most?: number; least?: number; steady?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const item = useRef<HTMLDivElement>(null);
  const boxed = useRef("");
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const b = box.current;
    const i = item.current;
    if (!b || !i) return;
    const fit = () => {
      if (!i.offsetWidth || !i.offsetHeight) return;
      const next = Math.max(least, Math.min(most, b.clientWidth / i.offsetWidth, b.clientHeight / i.offsetHeight));
      // (Steady: the same picture as it goes on. It may come down to make room, never grow back, so a robot
      // doesn't change size from one frame to the next.)
      const now = `${b.clientWidth}x${b.clientHeight}`;
      const hold = steady && boxed.current === now;
      boxed.current = now;
      setK((cur) => {
        const to = Math.abs(cur - next) < 0.015 ? cur : Math.floor(next * 100) / 100;
        return hold ? Math.min(cur, to) : to;
      });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    ro.observe(i);
    return () => ro.disconnect();
  }, [most, least, steady]);
  return (
    <div ref={box} className={cn("relative h-full w-full", className)}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div ref={item} className="w-max shrink-0" style={k === 1 ? undefined : { transform: `scale(${k})` }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** The round "hear it again" button. It lights up while its words are being spoken — the question
 *  read on arrival, or replayed — so a child who can't read sees where the voice comes from. */
export function SpeakerButton({ parts, className, size = 56 }: { parts: Part[] | null; className?: string; size?: number }) {
  const now = useSyncExternalStore(subscribeVoice, speakingNow, () => null);
  const on = !!parts?.length && now === partsKey(parts);
  return (
    <Chunk
      tone={on ? "violet" : "blue"}
      aria-label="Hear it again"
      className={cn("relative flex shrink-0 items-center justify-center rounded-full", className)}
      style={{ width: size, height: size, borderRadius: 999 }}
      onClick={() => {
        sfx("tap");
        if (parts?.length) void say(parts);
      }}
    >
      {on && <span className="l-hear-ring pointer-events-none absolute inset-0 rounded-full" aria-hidden />}
      <Volume2 style={{ width: size * 0.48, height: size * 0.48 }} strokeWidth={2.6} className={cn(on && "l-hear-wiggle")} />
    </Chunk>
  );
}

// ── Bursts: stars and sparkles that fly out of a right answer ────────────────────────────
type Burst = { id: number; x: number; y: number; bits: { e: string; dx: number; dy: number; r: number; s: number; d: number }[] };
const BURST_BITS = {
  star: ["⭐", "✨", "🌟", "💫"],
  sea: ["💧", "✨", "⭐", "🐚"],
  heart: ["💖", "✨", "⭐", "💛"],
};

export function useBursts() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const id = useRef(0);
  const fire = useCallback((x: number, y: number, kind: keyof typeof BURST_BITS = "star", count = 10) => {
    const set = BURST_BITS[kind];
    const b: Burst = {
      id: ++id.current,
      x,
      y,
      bits: Array.from({ length: count }, (_, i) => {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.6;
        const dist = 70 + Math.random() * 90;
        return { e: set[i % set.length], dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist - 30, r: (Math.random() * 2 - 1) * 200, s: 0.7 + Math.random() * 0.7, d: 650 + Math.random() * 450 };
      }),
    };
    setBursts((bs) => [...bs, b]);
    window.setTimeout(() => setBursts((bs) => bs.filter((x) => x.id !== b.id)), 1300);
  }, []);
  /** Fire from the middle of an element. */
  const fireAt = useCallback(
    (el: Element | null | undefined, kind?: keyof typeof BURST_BITS, count?: number) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      fire(r.left + r.width / 2, r.top + r.height / 2, kind, count);
    },
    [fire],
  );
  return { bursts, fire, fireAt };
}

export function BurstLayer({ bursts }: { bursts: Burst[] }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden>
      {bursts.map((b) =>
        b.bits.map((bit, i) => (
          <span
            key={`${b.id}-${i}`}
            className="l-particle"
            style={{ left: b.x, top: b.y, "--dx": `${bit.dx}px`, "--dy": `${bit.dy}px`, "--r": `${bit.r}deg`, "--s": bit.s, "--d": `${bit.d}ms` } as CSSProperties}
          >
            <Glyph e={bit.e} size={36} />
          </span>
        )),
      )}
    </div>
  );
}

// ── Drag ─────────────────────────────────────────────────────────────────────────────────
/** Pointer drag for one element: it follows the finger, and on release we report what it was
 *  dropped on (the nearest [data-drop] under the finger). A quick touch without moving is a tap. */
/** How much the lesson's stage is showing an activity larger than it was laid out (LessonPlayer's
 *  FitStage). A dragged tile moves in its own, un-scaled space, so it divides by this to stay
 *  under the finger. */
export const stageScale = { value: 1 };

export function useDrag(opts: { onDrop?: (target: HTMLElement | null) => void; onTap?: () => void; onLift?: () => void; disabled?: boolean }) {
  const ref = useRef<HTMLElement | null>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const moved = useRef(false);
  const [dragging, setDragging] = useState(false);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  const reset = () => {
    const el = ref.current;
    if (el) {
      el.style.transform = "";
      el.style.transition = "transform 320ms var(--ease-tide, cubic-bezier(0.22,1,0.36,1))";
    }
    start.current = null;
    moved.current = false;
    setDragging(false);
  };

  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (optsRef.current.disabled || start.current) return;
      ref.current = e.currentTarget;
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      moved.current = false;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current;
      const el = ref.current;
      if (!s || !el || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (!moved.current && Math.hypot(dx, dy) > 8) {
        moved.current = true;
        setDragging(true);
        optsRef.current.onLift?.();
      }
      if (moved.current) {
        el.style.transition = "none";
        const k = stageScale.value || 1;
        el.style.transform = `translate(${dx / k}px, ${dy / k}px) scale(1.06) rotate(${Math.max(-4, Math.min(4, dx / 40))}deg)`;
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current;
      const el = ref.current;
      if (!s || e.pointerId !== s.id) return;
      if (!moved.current) {
        reset();
        optsRef.current.onTap?.();
        return;
      }
      const target = dropTargetAt(e.clientX, e.clientY, el);
      reset();
      optsRef.current.onDrop?.(target);
    },
    onPointerCancel: () => reset(),
  };
  return { handlers, dragging };
}

export function dropTargetAt(x: number, y: number, ignore?: Element | null): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (const el of document.elementsFromPoint(x, y)) {
    if (ignore && ignore.contains(el)) continue;
    const t = (el as HTMLElement).closest?.("[data-drop]") as HTMLElement | null;
    if (t) return t;
  }
  return null;
}

/** A round progress ring (daily goal). */
export function Ring({ value, size = 64, stroke = 8, color = "var(--l-gold)", track = "rgba(255,255,255,0.35)", children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset 700ms cubic-bezier(0.22,1,0.36,1)" }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

/** 0–3 stars in a row. */
export function Stars({ n, size = 20, className }: { n: number; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <Glyph key={i} e="⭐" size={size * 1.15} style={{ filter: i < n ? "none" : "grayscale(1) opacity(0.35)" }} />
      ))}
    </span>
  );
}

/** Shuffle once per mount (choices shouldn't always sit in the same spot). The seed carries the
 *  play's id, so the order changes from one play of a lesson to the next. */
export function useShuffled<T>(items: T[], seed: string): T[] {
  const [out] = useState(() => shuffleSeeded(items, seed));
  return out;
}

/** Shuffled, but never in the original order (for "put these in order" — it can't start solved). */
export function useShuffledApart<T>(items: T[], seed: string): T[] {
  const [out] = useState(() => {
    const s = shuffleSeeded(items, seed);
    return items.length > 1 && s.every((x, i) => x === items[i]) ? [...s.slice(1), s[0]] : s;
  });
  return out;
}

export function shuffleSeeded<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = (h >>> 0) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
