"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A progress ring that fills like water rising — eased, never jumping (an SVG stroke, so it
 *  animates where a conic gradient can't). `children` sit in the middle. */
export function Ring({
  value,
  size,
  stroke = 5,
  color,
  track = "var(--k-raise)",
  className,
  children,
}: {
  /** 0–1. */
  value: number;
  size: number;
  stroke?: number;
  color: string;
  track?: string;
  className?: string;
  children?: ReactNode;
}) {
  const v = Math.max(0, Math.min(1, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ opacity: v > 0 ? 1 : 0, transition: "stroke-dashoffset 900ms var(--ease-tide), opacity 300ms, stroke 400ms" }}
        />
      </svg>
      {children}
    </span>
  );
}
