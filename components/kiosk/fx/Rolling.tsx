"use client";

import { cn } from "@/lib/cn";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** A number that rolls to its new value, each digit gliding like an odometer (stars, counts).
 *  Screen readers get the plain number. */
export function Rolling({ value, pad = 1, className }: { value: number; /** At least this many digits ("05"). */ pad?: number; className?: string }) {
  const n = Math.max(0, Math.trunc(value));
  const digits = String(n).padStart(pad, "0").split("");
  return (
    <span className={cn("roll", className)}>
      <span className="sr-only">{n}</span>
      {digits.map((d, i) => (
        // Keyed from the right, so the ones stay the ones when a new digit appears.
        <span key={digits.length - i} aria-hidden className="roll-col">
          <span className="roll-strip" style={{ transform: `translate3d(0, ${-10 * Number(d)}%, 0)` }}>
            {DIGITS.map((x) => (
              <span key={x} className="roll-digit">
                {x}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
