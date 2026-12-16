// Which rank each kid had the last time THIS wall looked (kept on the device, like wallPrefs),
// so a new rank is said once and only once: not again after a reload, and never for the ranks a
// kid already had when ranks first arrived on a wall.

const KEY = "harbor-ranks-seen";
type Seen = Record<string, number>;
let seen: Seen | null = null;

function load(): Seen {
  if (seen) return seen;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    seen = v && typeof v === "object" ? (v as Seen) : {};
  } catch {
    seen = {};
  }
  return seen;
}

export type RankNews = { childId: string; from: number; to: number };

/** Pure: what's new between what was seen and where the kids stand now. A kid seen for the
 *  first time is noted quietly; a rank that went down (a step un-ticked) is just noted. */
export function rankChanges(was: Seen, now: Record<string, number>): { next: Seen; news: RankNews[] } {
  const next: Seen = { ...was };
  const news: RankNews[] = [];
  for (const [childId, to] of Object.entries(now)) {
    const from = was[childId];
    if (typeof from === "number" && to > from) news.push({ childId, from, to });
    next[childId] = to;
  }
  return { next, news };
}

/** Tell this wall where each kid stands; get back the kids whose rank just went up. */
export function rankNews(now: Record<string, number>): RankNews[] {
  const { next, news } = rankChanges(load(), now);
  const changed = Object.keys(next).some((k) => next[k] !== seen?.[k]);
  seen = next;
  if (changed) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private mode: it's said again after a reload, which is harmless */
    }
  }
  return news;
}
