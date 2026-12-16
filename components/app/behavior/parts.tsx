"use client";

import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { SLIP_COLOR, SLIP_LEVELS, type SlipLevel } from "@/lib/slips";
import { consequenceWords, type Consequence } from "@/lib/discipline";

/** The day's score as a ring: how full the day is, with the kid's own line marked on it. */
export function ScoreRing({ pct, line, size = 56, color }: { pct: number | null; line: number; size?: number; color?: string | null }) {
  const stroke = Math.max(5, Math.round(size / 9));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, pct ?? 0)) / 100;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={pct == null ? "No score yet today" : `${pct} percent so far. The good-day line is ${line}.`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c-surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color ?? "var(--c-accent)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ opacity: v > 0 ? 1 : 0, transition: "stroke-dashoffset 700ms cubic-bezier(.2,.7,.2,1)" }}
        />
      </svg>
      {/* The kid's own line, as a notch on the ring. */}
      <span className="absolute inset-0" style={{ transform: `rotate(${line * 3.6}deg)` }} aria-hidden>
        <span className="absolute left-1/2 top-[-2px] -ml-[1.5px] block w-[3px] rounded-sm bg-beacon" style={{ height: stroke + 5, boxShadow: "0 0 0 1.5px var(--c-surface)" }} />
      </span>
      <span className="font-display font-extrabold tabular-nums leading-none text-fg" style={{ fontSize: Math.round(size * 0.3) }}>
        {pct == null ? "–" : pct}
      </span>
    </span>
  );
}

/** A slip's level beside it, in its color and in words: yellow "Small", orange "A rule", red
 *  "Serious". (Never the color alone.) */
export function LevelTag({ level, className }: { level: SlipLevel; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-1.5 pr-2 text-xs font-semibold text-fg-muted", className)}>
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: SLIP_COLOR[level] }} aria-hidden />
      {SLIP_LEVELS[level - 1].name}
    </span>
  );
}

/** The tile behind a slip's picture, tinted with its color (green once it's made right). */
export const levelTint = (color: string): React.CSSProperties => ({ background: `color-mix(in srgb, ${color} 20%, transparent)`, boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${color} 55%, transparent)` });

/** What slips set off, each with a way to take it back. */
export function ConsequenceList({ items, pending, onTakeBack, className }: { items: Consequence[]; pending: boolean; onTakeBack: (c: Consequence) => void; className?: string }) {
  if (!items.length) return null;
  return (
    <ul className={cn("divide-y divide-line overflow-hidden rounded-xl border border-line", className)}>
      {items.map((c) => (
        <li key={c.id} className="flex min-h-12 items-center gap-3 px-3 py-1.5">
          <span className="min-w-0 flex-1 text-sm font-medium leading-snug text-fg">{consequenceWords(c)}</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => onTakeBack(c)}
            aria-label={`Take back: ${c.label}`}
            className="tap inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-accent transition hover:bg-surface-2 disabled:opacity-60"
          >
            <RotateCcw className="h-4 w-4" aria-hidden /> Take back
          </button>
        </li>
      ))}
    </ul>
  );
}
