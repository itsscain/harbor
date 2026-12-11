// What a routine step says and asks for — shared by the "Right now" board on Today and each
// kid's own screen, so both read a step the same way.

import type { KioskStep } from "./types";

/** Spoken text for a step — the custom read-aloud if set, else the label. */
export function spoken(step: Pick<KioskStep, "label" | "read_aloud">): string {
  const r = step.read_aloud?.trim();
  return r && r.length ? r : step.label;
}

/** A choice / sub-step options blob (jsonb) as clean {icon, label} rows. */
export function stepOptions(v: unknown): { icon: string; label: string }[] {
  if (!Array.isArray(v)) return [];
  return v.map((o) => {
    const r = (o ?? {}) as Record<string, unknown>;
    return { icon: r.icon ? String(r.icon) : "", label: r.label ? String(r.label) : "" };
  });
}

const NUMBER: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30,
};
const MINUTES = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)[\s-]+(?:[a-z]+\s)?min(?:ute)?s?\b/i;

/** How long a step takes, when it says so — its own duration, or a "two minutes" / "20 minutes"
 *  in its name or hint. Drives the picture timer (time a kid can SEE). Null = no timer. */
export function stepMinutes(step: Pick<KioskStep, "duration_min" | "label" | "hint">): number | null {
  if (step.duration_min && step.duration_min > 0) return Math.min(90, step.duration_min);
  const m = MINUTES.exec(`${step.label} · ${step.hint ?? ""}`);
  if (!m) return null;
  const n = NUMBER[m[1].toLowerCase()] ?? Number(m[1]);
  return Number.isFinite(n) && n >= 1 && n <= 60 ? n : null;
}
