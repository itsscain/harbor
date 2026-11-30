import { dayKeyInTz, weekdayInTz } from "@/lib/tz";
import { dayNumOfKey, weekdayOf } from "@/lib/calendar/rrule";
import type { KioskChore } from "./types";

// Harbor 3 · P3 — who a chore is for, on which day. A chore is for any mix of kids and grown-ups
// (`assignee_ids`) in one of three ways:
//   each   — everyone listed does it (each gets their own checkmark; kids earn stars)
//   rotate — they take turns, one per week (Monday-start weeks in the family zone)
//   anyone — whoever gets to it first (with nobody listed = anyone in the family); done once a day
// Older rows (before 0089) only had child_id / rotation_member_ids — read as each / rotate.

type ChoreLike = Pick<KioskChore, "child_id" | "days_of_week" | "active"> & {
  assignee_ids?: string[] | null;
  assign_mode?: "each" | "rotate" | "anyone" | null;
  rotation_member_ids?: string[] | null;
  due_date?: string | null;
};

/** Stable week index since a fixed Monday (1970-01-05) for a family day key. */
export function weekIndexOf(dayKey: string): number {
  return Math.floor((dayNumOfKey(dayKey) - dayNumOfKey("1970-01-05")) / 7);
}

/** Legacy: the week index of a Date's LOCAL parts (callers that pass a family-day Date). */
export function weekIndex(d: Date = new Date()): number {
  const ref = Date.UTC(1970, 0, 5);
  const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.floor((t - ref) / (7 * 86_400_000));
}

const weekOf = (day?: Date | string) => (typeof day === "string" ? weekIndexOf(day) : weekIndex(day ?? new Date()));

export function choreMode(chore: ChoreLike): "each" | "rotate" | "anyone" {
  if (chore.assign_mode === "anyone" || chore.assign_mode === "rotate" || chore.assign_mode === "each") return chore.assign_mode;
  return Array.isArray(chore.rotation_member_ids) && chore.rotation_member_ids.length >= 2 ? "rotate" : "each";
}

/** Everyone listed on the chore (still in the family when `validIds` is given). */
export function choreAssignees(chore: ChoreLike, validIds?: Set<string>): string[] {
  const base = chore.assignee_ids?.length
    ? chore.assignee_ids
    : Array.isArray(chore.rotation_member_ids) && chore.rotation_member_ids.length >= 2
      ? chore.rotation_member_ids
      : chore.child_id
        ? [chore.child_id]
        : [];
  return validIds ? base.filter((id) => validIds.has(id)) : base;
}

/** Whose chore it is that day. `anyone` → [] (it sits in the "Anyone" column). */
export function choreOwners(chore: ChoreLike, validIds?: Set<string>, day?: Date | string): string[] {
  const mode = choreMode(chore);
  if (mode === "anyone") return [];
  const list = choreAssignees(chore, validIds);
  if (mode === "rotate" && list.length >= 2) {
    const w = weekOf(day);
    return [list[((w % list.length) + list.length) % list.length]];
  }
  return list;
}

/** Is this chore `memberId`'s to do that day (each / their turn)? Anyone-chores are for nobody
 *  in particular — see `canClaim`. */
export function choreIsFor(chore: ChoreLike, memberId: string, validIds?: Set<string>, day?: Date | string): boolean {
  return choreOwners(chore, validIds, day).includes(memberId);
}

/** Can `memberId` check off this anyone-chore? (Nobody listed = anyone in the family.) */
export function canClaim(chore: ChoreLike, memberId: string, validIds?: Set<string>): boolean {
  if (choreMode(chore) !== "anyone") return false;
  const list = choreAssignees(chore, validIds);
  return list.length === 0 || list.includes(memberId);
}

/** Does the chore happen on `date` (a one-time chore only on its date)? */
export function choreRunsToday(chore: ChoreLike, tz: string, date: Date | number = new Date()): boolean {
  if (!chore.active) return false;
  if (chore.due_date) return dayKeyInTz(date, tz) === chore.due_date;
  const days = chore.days_of_week;
  return !days || days.length === 0 || days.includes(weekdayInTz(date, tz));
}

/** Does the chore happen on the family day `dayKey`? */
export function choreRunsOn(chore: ChoreLike, dayKey: string): boolean {
  if (!chore.active) return false;
  if (chore.due_date) return chore.due_date === dayKey;
  const days = chore.days_of_week;
  if (!days || days.length === 0) return true;
  return days.includes(weekdayOf(dayNumOfKey(dayKey)));
}

/** True when the chore rotates between people (the wall's "takes turns" hint). */
export function isRotating(chore: ChoreLike): boolean {
  return choreMode(chore) === "rotate" && choreAssignees(chore).length >= 2;
}

/** Back-compat: the first person a chore is for today ("" for anyone-chores). Prefer choreIsFor. */
export function choreAssignee(chore: ChoreLike, validIds?: Set<string>, d?: Date | string): string {
  return choreOwners(chore, validIds, d)[0] ?? "";
}
