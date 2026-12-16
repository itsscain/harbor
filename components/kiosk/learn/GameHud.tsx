"use client";

import { type ReactNode } from "react";
import { Check, Star, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { GlyphRow } from "./art/Glyph";
import { FitStage } from "./FitStage";

// The line across the top of every Arcade game: the score, what to do, and how much of the round
// is left. It's the same in all of them, and right or wrong is said HERE (a mark that lands on the
// score), so a board never jumps under a finger when an answer goes in. The time is a bar, never a
// number: it's there to see, not to count.

export type GameFlash = { ok: boolean; k: number } | null;

export function GameHud({ score, left, total, flash, children, extra }: { score: number; /** Seconds left, and the whole round (leave them out for a game without a clock). */ left?: number; total?: number; flash?: GameFlash; /** What to do. */ children?: ReactNode; /** Beside what to do (a streak). */ extra?: ReactNode }) {
  return (
    <div className="l-ghud">
      <span className="l-ghud__score" role="img" aria-label={`Score ${score}`}>
        <Star className="h-[22px] w-[22px] fill-current text-[var(--l-gold)]" strokeWidth={0} aria-hidden />
        <b key={score} className="l-pop-in">
          {score}
        </b>
        {flash && (
          <span key={flash.k} className="l-ghud__flash" data-ok={flash.ok || undefined} aria-hidden>
            {flash.ok ? <Check className="h-5 w-5" strokeWidth={3.4} /> : <X className="h-5 w-5" strokeWidth={3.4} />}
          </span>
        )}
      </span>
      <span className="l-ghud__what">
        {children}
        {extra}
      </span>
      {left !== undefined && total ? (
        <span className="l-ghud__bar" data-low={left < 8 || undefined} role="img" aria-label="Time left">
          <span style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / total))})` }} />
        </span>
      ) : null}
    </div>
  );
}

/** The board under that line: as large as the screen allows. Its size is settled when the round
 *  starts and after that it only ever comes down, so nothing grows or jumps under a finger.
 *  (A BurstLayer goes outside it: a scaled board would throw its stars to the wrong place.) */
export function GameBoard({ locked, gap = 24, children }: { /** Taps rest for a moment (just after a wrong one). */ locked?: boolean; gap?: number; children: ReactNode }) {
  return (
    <FitStage on still steady gutter={24} least={0.6}>
      <div className={cn("relative flex w-full flex-col items-center transition-opacity", locked && "opacity-85")} style={{ gap }}>
        {children}
        {locked && <div className="absolute inset-0 z-10" aria-hidden />}
      </div>
    </FitStage>
  );
}

/** What to do, in a few words, with its picture on a light tile. */
export function GameTopic({ e, children, big }: { e?: string; children: ReactNode; big?: boolean }) {
  return (
    <span className={cn("l-topic", big && "!text-[24px]")}>
      {e && (
        <span className="l-topic__pic" aria-hidden>
          <GlyphRow s={e} size={[...e].length > 2 ? 18 : 25} />
        </span>
      )}
      {children}
    </span>
  );
}
