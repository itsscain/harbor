"use client";

import { Pic } from "@/components/ui/Pic";

/** A routine step's picture on the wall: Harbor's own drawing of whatever the family chose
 *  (a star when they chose nothing). Sizes itself to its box (`.step-pic` in globals.css).
 *  The one picture component for every Harbor screen is `Pic` — this is the wall's name for it. */
export function StepPic({ e, className }: { e: string | null | undefined; className?: string }) {
  return <Pic e={e || "⭐"} className={className} />;
}
