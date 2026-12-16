"use client";

import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { SLIP_LEVELS, type SlipLevel } from "@/lib/slips";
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

/** "A rule" / "Serious" beside a slip (a small one needs no tag). */
export function LevelTag({ level, className }: { level: SlipLevel; className?: string }) {
  if (level === 1) return null;
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", level === 3 ? "bg-beacon/15 text-beacon" : "bg-surface-2 text-fg-muted", className)}>{SLIP_LEVELS[level - 1].name}</span>;
}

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
