"use client";

import { cn } from "@/lib/cn";

/** A check mark that draws itself, the way a pen would. */
export function DrawCheck({ className, strokeWidth = 3.2 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={cn("draw-check", className)} aria-hidden>
      <path d="M5 12.6 9.8 17.4 19 7.4" pathLength={1} />
    </svg>
  );
}
