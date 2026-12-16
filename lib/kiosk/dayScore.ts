// A kid's day as a score, from the wall's own state (rules: lib/grade.ts; the phone and the
// server count the same things from the database, in lib/today.ts). It works offline: the
// wall knows today's routines, what's ticked, and the slips it has.

import type { KioskChild, KioskState } from "@/lib/kiosk/types";
import { childRoutinesToday, doneToday, routineProgress, routineWindow } from "@/lib/lantern/day";
import { choresFor, doneOn } from "@/lib/kiosk/choreDay";
import { serviceDay, trustedNow, tzOf } from "@/lib/kiosk/time";
import { countDay, gradeDay, kidScore, lineFor, readScore, scoreOn, scoreWeek, settled, type DayRow, type KidScore, type ScoreDay, type ScoreSettings } from "@/lib/grade";
import { addDays, dayLetter, goodDayMinute, slipsAllowed, slipsInUse, slipsOn } from "@/lib/slips";
import { minutesIntoDayInTz } from "@/lib/tz";

/** The family's choices for the day's score, and whether it's on right now. */
export function scoring(state: KioskState): ScoreSettings & { live: boolean } {
  const set = readScore(state.snapshot.household.settings);
  return { ...set, live: scoreOn(set, slipsInUse(state.snapshot.slips, trustedNow(state))) };
}

/** One kid's day so far, or null when this family doesn't score days (or the kid is too young
 *  for slips). */
export function kidDayScore(state: KioskState, child: KioskChild): KidScore | null {
  const set = scoring(state);
  const now = trustedNow(state);
  if (!set.live || !slipsAllowed(child.birthday, now)) return null;
  const tz = tzOf(state);
  const today = serviceDay(state);
  const nowMin = minutesIntoDayInTz(now, tz);
  const closing = nowMin >= goodDayMinute(child.settings);
  const done = doneToday(state, child.id);
  const rows: DayRow[] = childRoutinesToday(state, child.id, tz)
    .map((r) => {
      const p = routineProgress(state, r, done, child.id);
      const w = routineWindow(state, r, child.id, tz).kind;
      const state_: DayRow["state"] = p.total > 0 && p.done >= p.total ? "done" : w === "none" ? "anytime" : w === "open" ? "now" : w === "upcoming" ? "later" : "earlier";
      return { total: p.total, done: p.done, state: state_ };
    })
    .filter((r) => r.total > 0);
  const marks = doneOn(state, child.id, today);
  const counts = countDay(rows, choresFor(state, child.id, today).map((c) => ({ done: marks.includes(c.id) })), closing);
  const grade = gradeDay({ ...counts, slips: slipsOn(state.snapshot.slips, child.id, today, tz), nowMin, closing, tz, behavior: slipsInUse(state.snapshot.slips, now) });
  const kept = (state.snapshot.day_grades ?? []).find((d) => d.child_id === child.id && d.day === today);
  return settled(kidScore(grade, lineFor(child.settings, state.snapshot.day_grades, child.id, today), set, closing), kept);
}

/** The last seven days for a kid's week of bars: the days as they were kept, and today so far. */
export function kidScoreWeek(state: KioskState, child: KioskChild, today: KidScore | null): ScoreDay[] {
  return scoreWeek(state.snapshot.day_grades, child.id, serviceDay(state), today, dayLetter, addDays, 7);
}
