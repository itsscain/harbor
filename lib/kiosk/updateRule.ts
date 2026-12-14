// When an always-on screen may load a newer release into itself (see autoUpdate.ts). Pure, so
// `node scripts/check-update.mjs` can hold it to its promises.

/** A reload that didn't land on the new build isn't tried again for this long (no loops). */
export const TRY_AGAIN_AFTER = 6 * 3_600_000;

/** Pure: is now the moment to load the newer build? */
export function shouldUpdate(q: {
  live: string | null;
  mine: string;
  /** The wall is showing its resting screen. */
  resting: boolean;
  /** Something is in progress (a routine's open, a calm-down, a lesson, a timer). */
  busy: boolean;
  /** Milliseconds since anyone touched it. */
  idle: number;
  /** The last build it tried to load, and when (so a reload that didn't take can't loop). */
  tried: { build: string; at: number } | null;
  now: number;
}): boolean {
  if (!q.live || q.live === "dev" || q.mine === "dev" || q.live === q.mine || q.busy) return false;
  if (q.tried && q.tried.build === q.live && q.now - q.tried.at < TRY_AGAIN_AFTER) return false;
  // Resting and untouched for a minute; or (a wall that never rests) untouched for half an hour.
  return q.resting ? q.idle >= 60_000 : q.idle >= 30 * 60_000;
}
