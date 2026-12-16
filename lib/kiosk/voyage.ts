// A kid's voyage as the wall knows it (rules: lib/voyage.ts). It works offline: the server's
// count of miles comes with each kid's stars, and the ticks this wall has made and not sent
// yet are added on top, so the meter moves the moment a step is ticked.

import type { KioskState } from "@/lib/kiosk/types";
import { serviceDay } from "@/lib/kiosk/time";
import { scoring } from "@/lib/kiosk/dayScore";
import { MILES, readVoyage, standing, stepWorth, weekStanding, type Standing, type VoyageSettings, type WeekStanding } from "@/lib/voyage";

/** The family's choices for the voyage. */
export const voyageOf = (state: KioskState): VoyageSettings => readVoyage(state.snapshot.household.settings);

/** Miles for what this wall has ticked and not sent yet (the server hasn't counted them). */
export function unsentMiles(state: KioskState, childId: string): number {
  let n = 0;
  for (const m of state.outbox ?? []) {
    if (m.kind === "completion" && m.child_id === childId) n += MILES.step;
    else if (m.kind === "chore_mark" && m.member_id === childId) n += MILES.chore;
  }
  return n;
}

/** A kid's sea miles right now, or null while the wall hasn't been told (an older server, or a
 *  wall that hasn't synced since ranks arrived). */
export function kidMiles(state: KioskState, childId: string): number | null {
  const known = state.miles?.[childId];
  return typeof known === "number" ? known + unsentMiles(state, childId) : null;
}

/** Where a kid stands on the ladder, or null when ranks are off or their miles aren't known. */
export function kidStanding(state: KioskState, childId: string): Standing | null {
  if (!voyageOf(state).on) return null;
  const miles = kidMiles(state, childId);
  return miles == null ? null : standing(miles);
}

/** This week's good days against the family's goal, or null when the family doesn't keep days
 *  (no score) or has the week's goal off. */
export function kidWeek(state: KioskState, childId: string): WeekStanding | null {
  const v = voyageOf(state);
  if (!v.on || !v.week.on || !scoring(state).live) return null;
  const mine = (state.snapshot.day_grades ?? []).filter((d) => d.child_id === childId);
  return weekStanding(mine, serviceDay(state), v.week.days);
}

/** A kid's usual day of stars (0 = not enough days to say). */
export const kidPace = (state: KioskState, childId: string): number => state.pace?.[childId] ?? 0;

/** What a finished step is worth on this wall's routines (for "a full week brings 25 stars"). */
export const typicalStepOf = (state: KioskState): number => stepWorth((state.snapshot.steps ?? []).map((s) => s.reward_points ?? 0));
