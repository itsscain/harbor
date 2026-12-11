"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

/** The one checkbox on the wall: an empty ring that fills with color while its check draws
 *  itself. (Transitions, not animations: something already done when a screen opens just is.) */
export function CheckDot({ on, color = "var(--k-good)", ink = "#fff", size = 30, className }: { on: boolean; color?: string; ink?: string; size?: number; className?: string }) {
  return (
    <span className={cn("check-dot", className)} data-on={on || undefined} style={{ width: size, height: size, "--c": color, "--ink": ink } as CSSProperties} aria-hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 12.6 10.2 16.8 18 8" pathLength={1} />
      </svg>
    </span>
  );
}
