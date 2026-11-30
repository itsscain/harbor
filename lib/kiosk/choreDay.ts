import type { KioskChore, KioskState } from "./types";
import { serviceDay, tzOf } from "./time";
import { canClaim, choreIsFor, choreMode, choreRunsOn } from "./chores";

// Harbor 3 · P3 — the family's chores on one family day, read from the wall's state: whose they
// are, who already did them, and the Anyone list. Today's checkmarks come from the local progress
// books (kids' `progress`, grown-ups' `personProgress`) so a tap shows instantly; other days come
// from the server's chore marks (`snapshot.chore_completions`). Every wall screen reads these.

export function familyIds(state: KioskState): Set<string> {
  return new Set([...state.snapshot.children.map((c) => c.id), ...(state.snapshot.people ?? []).map((p) => p.id)]);
}

function isKid(state: KioskState, id: string) {
  return state.snapshot.children.some((c) => c.id === id);
}

/** Chore ids `memberId` has checked off on `day` (today = the live books). */
export function doneOn(state: KioskState, memberId: string, day: string = serviceDay(state)): string[] {
  const out = new Set<string>();
  if (day === serviceDay(state)) {
    const book = isKid(state, memberId) ? state.progress : (state.personProgress ?? {});
    if (book[memberId]?.date === day) for (const id of book[memberId].completed) out.add(id);
  }
  for (const m of state.snapshot.chore_completions ?? []) {
    if (m.member_id === memberId && m.day === day && !m.deleted_at) out.add(m.chore_id);
  }
  return [...out];
}

/** Who checked this chore off on `day`. */
export function whoDid(state: KioskState, chore: KioskChore, day: string = serviceDay(state)): string[] {
  return [...familyIds(state)].filter((id) => doneOn(state, id, day).includes(chore.id));
}

/** The chores that are `memberId`'s own on `day` (everyone-listed ones + their turn). */
export function choresFor(state: KioskState, memberId: string, day: string = serviceDay(state)): KioskChore[] {
  const ids = familyIds(state);
  return (state.snapshot.chores ?? [])
    .filter((c) => choreRunsOn(c, day) && choreIsFor(c, memberId, ids, day))
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** "Anyone can do it" chores on `day`. */
export function anyoneChores(state: KioskState, day: string = serviceDay(state)): KioskChore[] {
  return (state.snapshot.chores ?? []).filter((c) => choreRunsOn(c, day) && choreMode(c) === "anyone").sort((a, b) => a.sort_order - b.sort_order);
}

/** Anyone-chores `memberId` could still take today (nobody has yet). */
export function claimableFor(state: KioskState, memberId: string): KioskChore[] {
  const ids = familyIds(state);
  return anyoneChores(state).filter((c) => canClaim(c, memberId, ids) && whoDid(state, c).length === 0);
}

/** Anyone-chores `memberId` can take today, plus the ones they already took (so a checked one
 *  stays on their screen, done). */
export function anyoneFor(state: KioskState, memberId: string): KioskChore[] {
  const ids = familyIds(state);
  return anyoneChores(state).filter((c) => {
    if (!canClaim(c, memberId, ids)) return false;
    const who = whoDid(state, c);
    return who.length === 0 || who.includes(memberId);
  });
}

/** `memberId`'s chores today: how many, how many done. */
export function memberChoreProgress(state: KioskState, memberId: string): { done: number; total: number } {
  const mine = choresFor(state, memberId);
  const done = doneOn(state, memberId);
  return { total: mine.length, done: mine.filter((c) => done.includes(c.id)).length };
}

/** The whole family's chores today (everyone's own + the Anyone list). */
export function familyChoreTotals(state: KioskState): { done: number; total: number; pct: number } {
  let total = 0;
  let done = 0;
  for (const id of familyIds(state)) {
    const p = memberChoreProgress(state, id);
    total += p.total;
    done += p.done;
  }
  for (const c of anyoneChores(state)) {
    total++;
    if (whoDid(state, c).length) done++;
  }
  return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
}

/** The family day key for the wall (re-exported for screens that only need it). */
export function choreToday(state: KioskState): string {
  return serviceDay(state);
}
export { tzOf };
