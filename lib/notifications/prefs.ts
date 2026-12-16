// Notification preferences — shared types + defaults + the calm delivery logic (categories, quiet
// hours, lock-screen detail level). Pure/isomorphic so the Settings UI and the server dispatch agree.

// Granular, per-type categories so a parent can pick exactly what reaches their phone
// (event reminders vs. the daily AI summary vs. routines, etc.). `notifications.category`
// is a plain text column and `mergePrefs` tolerates unknown/legacy keys, so adding a
// category needs no migration and existing parents keep their saved toggles.
export type NotifCategory =
  | "distress" // tier 1 — a child needs you (SOS / calm corner); always on
  | "approvals" // tier 2 — a chore/reward is waiting for your OK
  | "grownups" // tier 2 — a grown-up you look after has a routine past its time
  | "slips" // tier 3 — a slip logged, one made right, the bin, a good day
  | "routines" // tier 3 — a routine finished, or was missed
  | "moments" // tier 3 — celebrations & milestones
  | "learning" // tier 3 — Harbor Learn: missions done, daily goal, units, streaks
  | "medication" // tier 3 — a dose is due or was missed
  | "messages" // tier 3 — a note posted to the wall for you
  | "events" // tier 4 — an upcoming calendar event
  | "briefing" // tier 4 — the daily summary from Harbor
  | "digest"; // tier 5 — the weekly wrap-up
export type DetailLevel = "full" | "names" | "discreet";

export type NotifPrefs = {
  categories: Record<NotifCategory, boolean>;
  quietHours: { enabled: boolean; start: string; end: string; allowCritical: boolean };
  detailLevel: DetailLevel;
  /** One summary in the evening in place of a push for each of the good-news kinds
   *  (SUMMARY_KINDS): they still land in the app at once, and the phone is told once, at `at`. */
  summary: { enabled: boolean; at: string };
};

/** The kinds that can wait for the evening summary: good news nobody has to act on. Anything
 *  that needs a grown-up (an ask, a slip, a dose, a late routine, an event coming up) never waits. */
export const SUMMARY_KINDS: NotifCategory[] = ["moments", "learning"];
export const SUMMARY_AT_DEFAULT = "19:30";

/** How long a push is still news, in seconds. Past that the push service drops it: a phone that
 *  was off for the afternoon doesn't wake up to "stuck on a step" from four hours ago. (The
 *  record in the app is kept either way.) */
export const CATEGORY_TTL: Record<NotifCategory, number> = {
  distress: 60 * 60,
  approvals: 3 * 60 * 60,
  grownups: 2 * 60 * 60,
  slips: 6 * 60 * 60,
  routines: 25 * 60,
  moments: 12 * 60 * 60,
  learning: 12 * 60 * 60,
  medication: 60 * 60,
  messages: 12 * 60 * 60,
  events: 2 * 60 * 60,
  briefing: 5 * 60 * 60,
  digest: 24 * 60 * 60,
};

/** How hard the push service should try to wake the phone: at once for a child who needs you,
 *  with the phone's next wake-up for the summaries. */
export function urgencyOf(tier: number): "high" | "normal" | "low" {
  return tier <= 1 ? "high" : tier <= 3 ? "normal" : "low";
}

/** Urgency tier per category (lower = more urgent). Tier 1 = "your child needs you". */
export const CATEGORY_TIER: Record<NotifCategory, number> = {
  distress: 1,
  approvals: 2,
  grownups: 2,
  slips: 3,
  routines: 3,
  moments: 3,
  learning: 3,
  medication: 3,
  messages: 3,
  events: 4,
  briefing: 4,
  digest: 5,
};

export const CATEGORY_LABEL: Record<NotifCategory, string> = {
  distress: "When your child needs you",
  approvals: "Approvals & requests",
  grownups: "A grown-up's routine runs late",
  slips: "Slips and the bin",
  routines: "Routines — finished or missed",
  moments: "Moments & celebrations",
  learning: "Learning — missions & milestones",
  medication: "Medication reminders",
  messages: "Messages from the wall",
  events: "Event reminders",
  briefing: "Daily summary from Harbor",
  digest: "Weekly digest",
};

/** One-line helper shown under each toggle in Settings. */
export const CATEGORY_DESC: Record<NotifCategory, string> = {
  distress: "SOS and calm-corner alerts. Always on.",
  approvals: "A chore or reward is waiting for your OK.",
  grownups: "Someone you look after is past a routine's time with steps left. Also when they finish it.",
  slips: "A slip is logged by someone else, a kid makes one right, a thing is due back from the bin, or it was a good day.",
  routines: "A child finishes their day, a window closes unfinished, or (with ADHD support) they're stuck on a step.",
  moments: "A new rank, a full week of good days, and other wins.",
  learning: "A lesson you assigned is done, the daily goal is hit, or a unit is finished.",
  medication: "A dose is coming up, or was missed.",
  messages: "A note posted to the wall for you.",
  events: "A heads-up before a calendar event. (With the morning summary off, also what's on today.)",
  briefing: "One message in the morning: what's on today and the routines waiting.",
  digest: "A gentle weekly recap of patterns and wins.",
};

/** Display order for the Settings list — most urgent first. */
export const CATEGORY_ORDER: NotifCategory[] = [
  "distress",
  "approvals",
  "grownups",
  "slips",
  "routines",
  "medication",
  "messages",
  "moments",
  "learning",
  "events",
  "briefing",
  "digest",
];

/** The categories Harbor actually sends today — what Settings shows. "routines" and "messages"
 *  stay in the type (saved prefs keep working) but have no sender yet, so they aren't offered. */
export const VISIBLE_CATEGORIES: NotifCategory[] = CATEGORY_ORDER.filter((c) => c !== "routines" && c !== "messages");

/** The three simple choices in Settings; anything else shows as "Custom". */
export const NOTIF_PRESETS: { key: "all" | "important" | "urgent"; label: string; on: NotifCategory[] }[] = [
  { key: "all", label: "Everything", on: VISIBLE_CATEGORIES },
  { key: "important", label: "The important stuff", on: ["distress", "approvals", "grownups", "medication", "events"] },
  { key: "urgent", label: "Only when a child needs you", on: ["distress"] },
];

/** Conservative, high-signal defaults: everything on, quiet hours off, full detail. */
export const DEFAULT_PREFS: NotifPrefs = {
  categories: {
    distress: true,
    approvals: true,
    grownups: true,
    slips: true,
    routines: true,
    moments: true,
    learning: true,
    medication: true,
    messages: true,
    events: true,
    briefing: true,
    digest: true,
  },
  quietHours: { enabled: false, start: "21:00", end: "07:00", allowCritical: true },
  detailLevel: "full",
  summary: { enabled: false, at: SUMMARY_AT_DEFAULT },
};

const CATS: NotifCategory[] = CATEGORY_ORDER;

/** Merge stored prefs over the defaults, tolerating partial/legacy shapes. */
export function mergePrefs(raw: unknown): NotifPrefs {
  const r = (raw ?? {}) as Partial<NotifPrefs> & { categories?: Partial<Record<NotifCategory, boolean>>; quietHours?: Partial<NotifPrefs["quietHours"]>; summary?: Partial<NotifPrefs["summary"]> };
  const categories = { ...DEFAULT_PREFS.categories };
  // A kind of notification added after someone saved their choices is on by default — unless they
  // had switched everything else off ("Only when a child needs you"): they asked for quiet.
  // (Judged by the kinds Settings offers; the hidden ones are saved as "on" whatever was picked.)
  const stored = VISIBLE_CATEGORIES.filter((c) => c !== "distress" && typeof r.categories?.[c] === "boolean");
  const quiet = stored.length > 0 && stored.every((c) => r.categories![c] === false);
  for (const c of CATS) {
    if (typeof r.categories?.[c] === "boolean") categories[c] = r.categories[c] as boolean;
    else if (quiet && c !== "distress") categories[c] = false;
  }
  const qh: Partial<NotifPrefs["quietHours"]> = r.quietHours ?? {};
  const detail: DetailLevel = r.detailLevel === "names" || r.detailLevel === "discreet" ? r.detailLevel : "full";
  const sum: Partial<NotifPrefs["summary"]> = r.summary ?? {};
  return {
    categories,
    detailLevel: detail,
    summary: { enabled: sum.enabled === true, at: typeof sum.at === "string" && /^\d{2}:\d{2}$/.test(sum.at) ? sum.at : SUMMARY_AT_DEFAULT },
    quietHours: {
      enabled: qh.enabled === true,
      start: typeof qh.start === "string" && /^\d{2}:\d{2}$/.test(qh.start) ? qh.start : DEFAULT_PREFS.quietHours.start,
      end: typeof qh.end === "string" && /^\d{2}:\d{2}$/.test(qh.end) ? qh.end : DEFAULT_PREFS.quietHours.end,
      allowCritical: qh.allowCritical !== false,
    },
  };
}

/** Minutes-since-midnight of the current time in the given IANA timezone. */
function nowMinutesInTz(tz: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    return (h % 24) * 60 + m;
  } catch {
    return -1;
  }
}

function hmToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h % 24) * 60 + (m || 0);
}

/** Is it currently inside the parent's quiet-hours window (handles overnight windows)? */
export function withinQuietHours(qh: NotifPrefs["quietHours"], tz: string): boolean {
  if (!qh.enabled) return false;
  const now = nowMinutesInTz(tz);
  if (now < 0) return false;
  const start = hmToMin(qh.start);
  const end = hmToMin(qh.end);
  if (start === end) return false;
  return start < end ? now >= start && now < end : now >= start || now < end; // overnight
}

export type PushDecision = "skip" | "record" | "push";

/** Decide what to do with an event for one parent: skip entirely (category off), write the in-app
 *  record only (held by quiet hours), or record + push. Tier 1 (distress) always pushes when the
 *  category is on and quiet-hours "allow critical" is set (default). */
export function decide(prefs: NotifPrefs, category: NotifCategory, tz: string): PushDecision {
  const tier = CATEGORY_TIER[category];
  // Tier 1 ("your child needs you") ALWAYS reaches the parent — checked BEFORE the category toggle so a
  // (mis)toggled distress category can never fully suppress a safety alert. Quiet hours only hold the
  // push (keeping the durable record + badge) and only if the parent explicitly disallowed critical.
  if (tier === 1) {
    return prefs.quietHours.enabled && withinQuietHours(prefs.quietHours, tz) && !prefs.quietHours.allowCritical ? "record" : "push";
  }
  if (prefs.categories[category] === false) return "skip";
  if (withinQuietHours(prefs.quietHours, tz)) return "record"; // hold the push; keep the record + badge
  // Good news waits for the evening summary when that's what they chose (the record is kept now).
  if (prefs.summary.enabled && SUMMARY_KINDS.includes(category)) return "record";
  return "push";
}

/** Apply the lock-screen detail level to a PUSH payload (the in-app record always keeps full detail). */
export function applyDetail(level: DetailLevel, title: string, body: string): { title: string; body: string } {
  if (level === "discreet") return { title: "Harbor", body: "You have an update — tap to open." };
  if (level === "names") return { title, body: "Tap to open." };
  return { title, body };
}
