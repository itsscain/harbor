// The wall's look (Harbor 3): bright by day, dark at night. A household picks the mode in
// the parent app (settings.appearance) and a single device can override it (device
// settings, same shape). "auto" follows the schedule in the FAMILY time zone, so every
// wall in the house flips at the same moment. Pure — shared by the wall and the app.

import { minutesIntoDayInTz } from "@/lib/tz";

export type WallTheme = "day" | "night";
export type AppearanceMode = "auto" | "day" | "night";
export type Appearance = { mode: AppearanceMode; dayStart: string; nightStart: string };

export const DEFAULT_APPEARANCE: Appearance = { mode: "auto", dayStart: "06:30", nightStart: "19:30" };

const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

function clockOr(v: unknown, fallback: string): string {
  return typeof v === "string" && CLOCK.test(v.trim()) ? v.trim().slice(0, 5).padStart(5, "0") : fallback;
}

function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Read one settings object's `appearance` (household or device), falling back field by field. */
export function readAppearance(
  settings: Record<string, unknown> | null | undefined,
  base: Appearance = DEFAULT_APPEARANCE,
): Appearance {
  const raw = (settings?.appearance ?? null) as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return base;
  const mode = raw.mode === "day" || raw.mode === "night" || raw.mode === "auto" ? raw.mode : base.mode;
  return { mode, dayStart: clockOr(raw.dayStart, base.dayStart), nightStart: clockOr(raw.nightStart, base.nightStart) };
}

/** The effective appearance for a device: its own override (if any) over the household's. */
export function effectiveAppearance(
  household: Record<string, unknown> | null | undefined,
  device: Record<string, unknown> | null | undefined,
): Appearance {
  return readAppearance(device, readAppearance(household));
}

/** Day or night at `nowMs` in the family tz. Handles a night that starts before the day
 *  (e.g. a night-shift family: day 20:00, night 08:00). Equal times → always day. */
export function wallThemeAt(a: Appearance, nowMs: number, tz: string): WallTheme {
  if (a.mode === "day" || a.mode === "night") return a.mode;
  const cur = minutesIntoDayInTz(nowMs, tz);
  const d = toMin(a.dayStart);
  const n = toMin(a.nightStart);
  if (d === n) return "day";
  const isDay = d < n ? cur >= d && cur < n : cur >= d || cur < n;
  return isDay ? "day" : "night";
}
