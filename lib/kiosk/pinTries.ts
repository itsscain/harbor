// Wrong PINs on this wall. ONE count for every place that asks (it used to be per dialog, so
// closing the dialog or reloading the page started the count again), kept across reloads.
// After five wrong tries the wall rests: 30 seconds, doubling to five minutes. Never harsh,
// but 10,000 guesses would take weeks.

const KEY = "harbor.pinTries.v1";
/** With no wrong try for this long, the count starts over. */
const FORGET_MS = 30 * 60_000;
const FREE_TRIES = 5;

type Saved = { n: number; last: number; lockUntil: number };

function load(): Saved {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    if (v && typeof v.n === "number" && typeof v.last === "number" && typeof v.lockUntil === "number") return { n: v.n, last: v.last, lockUntil: v.lockUntil };
  } catch {
    /* private mode, or nothing saved */
  }
  return { n: 0, last: 0, lockUntil: 0 };
}
function save(v: Saved | null) {
  try {
    if (v) window.localStorage.setItem(KEY, JSON.stringify(v));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* the count still holds for this page */
  }
}

/** How long the wall rests after the nth wrong try in a row (0 = not yet). */
export function pinWaitMs(tries: number): number {
  return tries < FREE_TRIES ? 0 : Math.min(300, 30 * 2 ** (tries - FREE_TRIES)) * 1000;
}

export function readPinTries(now: number): { tries: number; lockUntil: number } {
  const v = load();
  // (A clock set back can't shorten a rest: a saved time in the future beyond any real rest is kept as "from now".)
  if (now - v.last > FORGET_MS && v.lockUntil <= now) return { tries: 0, lockUntil: 0 };
  return { tries: v.n, lockUntil: Math.min(v.lockUntil, now + 300_000) };
}

export function notePinWrong(now: number): { tries: number; lockUntil: number } {
  const was = readPinTries(now);
  const tries = was.tries + 1;
  const wait = pinWaitMs(tries);
  const next = { n: tries, last: now, lockUntil: wait ? now + wait : 0 };
  save(next);
  return { tries, lockUntil: next.lockUntil };
}

export function notePinRight(): void {
  save(null);
}
