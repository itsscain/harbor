// On-device kiosk types. The kiosk's source of truth is IndexedDB; these mirror
// the snapshot returned by the rpc_kiosk_* functions plus local-only state.

import type { LearnResult } from "@/lib/learn/types";
import type { LearnEvent, LearnSnapshot } from "@/lib/learn/progress";
import type { BinItem, Slip } from "@/lib/slips";
import type { Consequence } from "@/lib/discipline";
import type { DayGradeRow } from "@/lib/grade";
import type { DayColor } from "@/lib/color-chart";

export type KioskChildProfile = {
  summary?: string;
  interests?: string[];
  motivators?: string[];
  encouragement?: string[];
  note?: string | null;
  updated_at?: string;
};

export type KioskChild = {
  id: string;
  name: string;
  avatar: string | null;
  photo_url: string | null;
  color: string | null;
  birthday: string | null;
  ai_profile: KioskChildProfile | null;
  sort_order: number;
  settings: Record<string, unknown> | null;
};

/** A wall-visible household member who isn't a kid — a parent, caregiver, or older
 *  sibling. They participate (own routines + Together Time) but earn NO points. */
export type KioskPerson = {
  id: string;
  name: string;
  avatar: string | null;
  photo_url: string | null;
  color: string | null;
  role: string; // 'parent' | 'caregiver' | 'sibling'
  settings: Record<string, unknown> | null;
  sort_order: number;
};

export type KioskRoutine = {
  id: string;
  /** A routine belongs to a child OR a person (exactly one is set) — unless shared. */
  child_id: string | null;
  person_id?: string | null;
  /** Together Time (§4.2): a shared parent+child moment, optionally linked to a child. */
  together?: boolean;
  with_child_id?: string | null;
  name: string;
  type: "schedule" | "first_then";
  active: boolean;
  sort_order: number;
  start_time: string | null;
  end_time: string | null;
  days_of_week: number[] | null;
  /** Family-wide scheduling (Routines P2 §2.1): 'shared' = defined once, assigned to many. */
  scope?: "child" | "shared";
  assigned_child_ids?: string[] | null;
  /** §2.2: when set, the window comes from the named template, not the fields above. */
  schedule_template_id?: string | null;
  household_id?: string | null;
  /** Advanced builder (P3 §8.2): steps must be done in order — an out-of-order tap
   *  gets the no-silent-no-op nudge (§5) instead of completing. */
  strict_order?: boolean;
  /** How the arrival moment plays: 'auto' | 'confetti' | 'calm' | 'voyage' (null = auto). */
  celebration_style?: string | null;
  /** Per-routine sensory intensity override: 'calm' | 'standard' | 'vivid' (null = inherit child). */
  sensory_intensity?: string | null;
};

/** §2.2 — a reusable named window ("School Morning" 6:30–8:00 Mon–Fri). */
export type KioskScheduleTemplate = {
  id: string;
  household_id: string;
  name: string;
  start_time: string | null;
  end_time: string | null;
  days_of_week: number[] | null;
  sort_order: number;
};

/** §2.3 — a small per-child diff on a shared routine (never a duplicate). */
export type KioskRoutineOverride = {
  id: string;
  routine_id: string;
  child_id: string;
  time_offset_min: number;
  enabled: boolean;
};

/** A choice/sub-step option: an icon + label. */
export type KioskStepOption = { label: string; icon?: string | null };

export type KioskStep = {
  id: string;
  routine_id: string;
  order_index: number;
  label: string;
  icon: string | null;
  photo_url: string | null;
  step_type: "task" | "first" | "then";
  reward_points: number;
  start_time: string | null;
  duration_min: number | null;
  /** Skill Levels (§4.4): parent baseline scaffolding (1 full → 4 on your own). */
  support_level?: number;
  /** Advanced builder (P3 §8.2) — the step's interaction kind. Orthogonal to step_type
   *  (which is First/Then board position). 'standard' = a plain tap-to-complete. */
  kind?: "standard" | "timed" | "approval" | "together" | "choice" | "substep";
  /** Spoken instead of the label when read aloud (falls back to label). */
  read_aloud?: string | null;
  /** A gentle hint shown under the step on the wall. */
  hint?: string | null;
  /** Parent-facing "why this matters" — voiced on request, not shown by default. */
  why_note?: string | null;
  /** Parent-facing sensory note (not shown to the child). */
  sensory_note?: string | null;
  /** For kind='choice' — the options the child picks ONE of (autonomy, §8.2). */
  choice_options?: KioskStepOption[] | null;
  /** For kind='substep' — smaller parts the child ticks off; all done → step done. */
  substeps?: KioskStepOption[] | null;
  /** A "fun" step (story time, free time…): paused while the child is grounded (0094). */
  is_fun?: boolean;
};

/** Earned independence per (child, step) — synced for the parent's growth view. */
export type KioskSkillProgress = {
  id: string;
  child_id: string;
  step_id: string;
  streak: number;
  level_earned: number;
  last_date: string | null;
};

/** One chore checked off by one member on one family day (server record). */
export type KioskChoreMark = {
  id: string;
  chore_id: string;
  member_id: string;
  day: string;
  points: number;
  created_at: string;
  deleted_at?: string | null;
};

export type KioskChore = {
  id: string;
  /** The first kid it's for (what older walls read); null for a grown-up's or anyone chore. */
  child_id: string | null;
  title: string;
  icon: string | null;
  points: number;
  days_of_week: number[] | null;
  /** Older walls: the kids taking turns (kept in step by the chores_compat trigger). */
  rotation_member_ids: string[] | null;
  /** Harbor 3 (0089): the kids and/or grown-ups it's for. */
  assignee_ids?: string[] | null;
  /** each = everyone listed · rotate = taking turns weekly · anyone = first to do it. */
  assign_mode?: "each" | "rotate" | "anyone";
  /** A one-time chore on this date (YYYY-MM-DD); null = repeats on days_of_week. */
  due_date?: string | null;
  /** When true, completing it on the wall needs the parent PIN. */
  requires_approval?: boolean;
  active: boolean;
  sort_order: number;
};

/** A child's medication (§4.3). A calm tracker + ritual — NOT dosing instructions a
 *  child acts on alone, NOT a reward. */
export type KioskMedication = {
  id: string;
  child_id: string;
  name: string;
  dose: string | null;
  icon: string | null;
  helps_note: string | null;
  schedule_times: string[];
  days_of_week: number[] | null;
  with_food: boolean;
  parent_administered: boolean;
  active: boolean;
  sort_order: number;
};

/** A logged dose (today's, from the snapshot) so the wall shows taken state offline. */
export type KioskMedLog = {
  id: string;
  child_id: string;
  medication_id: string;
  dose_date: string;
  dose_time: string | null;
  status: string;
};

export type KioskCalmTool = {
  id: string;
  child_id: string | null;
  tool_type: "breathing" | "feelings" | "break" | "social_story";
  config: Record<string, unknown>;
  enabled: boolean;
  sort_order: number;
};

export type KioskEvent = {
  id: string;
  child_id: string | null;
  title: string;
  emoji: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  is_countdown: boolean;
  person_label: string | null;
  color: string | null;
  responsible_label: string | null;
  recurrence_rule: string | null;
  /** Harbor 3 (0084): who it's for — kids and/or grown-ups; empty = the whole family. */
  assignee_ids?: string[] | null;
  notes?: string | null;
  /** Shown as "Busy" on the wall (no title/details). */
  is_private?: boolean;
  /** RFC 5545 RRULE ("FREQ=WEEKLY;BYDAY=MO,WE"); expanded by lib/calendar/expand.ts. */
  rrule?: string | null;
  /** Skipped dates of a series (YYYY-MM-DD). */
  exdates?: string[] | null;
  /** The zone its times were written in (null = the family's). */
  tzid?: string | null;
  series_until?: string | null;
  /** An edited single date of a series: the series' id + the date it replaces. */
  recurrence_parent_id?: string | null;
  recurrence_date?: string | null;
  deleted_at?: string | null;
  /** Harbor 3 (0085): the subscribed calendar it came from (iCloud, Outlook, school…). */
  source_id?: string | null;
  /** 'harbor' | 'ics' | 'google' */
  origin?: string | null;
  read_only?: boolean;
};

/** A subscribed calendar as the wall knows it (name + color for its events' badge). */
export type KioskCalendarSource = { id: string; name: string; kind: string; color: string | null; busy_only: boolean };

export type KioskMeal = {
  id: string;
  date: string;
  meal_type: string;
  title: string;
  emoji: string | null;
  notes: string | null;
  sort_order: number;
  /** Harbor 3 (0091): its recipe, and who's cooking. */
  recipe_id?: string | null;
  cook_ids?: string[] | null;
};

/** A family photo (0092) — no storage paths on the wall; the bytes come via /api/kiosk/media. */
export type KioskPhoto = {
  id: string;
  caption: string | null;
  taken_at: string | null;
  width: number | null;
  height: number | null;
  show_on_wall: boolean;
  favorite: boolean;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
};

/** A family recipe (0091): ingredient lines go onto Groceries from the wall in a tap. */
export type KioskRecipe = {
  id: string;
  title: string;
  emoji: string | null;
  ingredients: unknown[];
  steps: string | null;
  notes: string | null;
  source_url: string | null;
  servings: number | null;
  minutes: number | null;
  deleted_at?: string | null;
};

export type KioskStoreItem = {
  id: string;
  child_id: string | null;
  label: string;
  emoji: string | null;
  image_url: string | null;
  cost_points: number;
  kind: string;
  sort_order: number;
  enabled: boolean;
};

/** A family list (Harbor 3 · 0090): Groceries, To-do, and any the family adds. */
export type KioskList = {
  id: string;
  name: string;
  kind: "grocery" | "todo" | "custom";
  icon: string | null;
  color: string | null;
  show_on_wall: boolean;
  sort_order: number;
  deleted_at?: string | null;
};

export type KioskListItem = {
  id: string;
  /** Which list it's on (0090); older rows only had list_kind. */
  list_id?: string | null;
  list_kind: string;
  name: string;
  category: string | null;
  quantity: string | null;
  checked: boolean;
  added_by_label: string | null;
  sort_order: number;
};

export type KioskWallMessage = {
  id: string;
  child_id: string | null;
  body: string;
  emoji: string | null;
  author_label: string | null;
  pinned: boolean;
  expires_at: string | null;
  created_at: string;
};

/** Command (Parent Power): an ephemeral "pop" the parent fired at this wall — a note,
 *  a praise burst, a gentle attention nudge, or a start-a-calm-moment. Expires ~90s
 *  after it's sent; the wall shows it once. */
export type KioskWallCommand = {
  id: string;
  child_id: string | null; // null = the whole house
  kind: string; // 'attention' | 'note' | 'praise' | 'calm'
  body: string | null;
  emoji: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
  expires_at: string;
};

/** Command §3: a kid's ask to a grown-up (screen time, help, a treat…). The wall shows
 *  its outcome once the parent approves/denies from their phone. */
export type KioskRequest = {
  id: string;
  child_id: string;
  kind: string;
  amount: number | null;
  body: string | null;
  status: string; // 'pending' | 'approved' | 'denied' | 'cancelled'
  response_note: string | null;
  created_at: string;
  decided_at: string | null;
};

export type KioskHouseRule = {
  id: string;
  /** rule: what we do here · consequence: a step of "if a choice slips" · slip: a named slip
   *  (title = what happened, detail = what makes it right; 0100). */
  kind: "rule" | "consequence" | "slip";
  title: string;
  detail: string | null;
  emoji: string | null;
  /** A named slip's level: 1 small · 2 a rule · 3 serious (0101). */
  level?: number | null;
  sort_order: number;
};

export type KioskGrounding = {
  id: string;
  child_id: string;
  reason: string | null;
  note: string | null;
  started_on: string;
  /** null = open-ended: grounded until a grown-up flips it off (0095). */
  ends_on: string | null;
  /** The moment it ends, when a grown-up set one on the Ground switch (0097). */
  ends_at?: string | null;
  pause_rewards: boolean;
  pause_screen_time: boolean;
  /** Fun steps are paused while grounded (0094; absent on older rows = paused). */
  pause_fun?: boolean;
  privileges_lost: string[] | null;
  status: string;
  created_at?: string;
  /** Minutes earned back with stars (0098). The end as first set = ends_at + this. */
  earned_back_min?: number;
};

export type KioskCornerPlan = {
  steps?: string[];
  reminder?: string;
  encouragement?: string;
};

export type KioskCorner = {
  id: string;
  child_id: string;
  reason: string | null;
  feeling: string | null;
  duration_minutes: number;
  started_at: string;
  ended_at: string | null;
  status: string;
  plan: KioskCornerPlan | null;
  report: string | null;
};

export type KioskReminder = {
  id: string;
  child_id: string | null;
  title: string;
  due_date: string;
  done: boolean;
  snoozed_until: string | null;
};

export type KioskHousehold = {
  id: string;
  name: string;
  plus_active: boolean;
  parent_pin_set: boolean;
  parent_pin_hash?: string | null;
  settings?: Record<string, unknown> | null;
};

export type KioskSnapshot = {
  household: KioskHousehold;
  children: KioskChild[];
  /** Parents/caregivers/siblings who appear on the wall (§4.1). */
  people?: KioskPerson[];
  routines: KioskRoutine[];
  steps: KioskStep[];
  /** Family-wide scheduling (Routines P2): reusable windows + per-child diffs. */
  schedule_templates?: KioskScheduleTemplate[];
  routine_child_overrides?: KioskRoutineOverride[];
  chores?: KioskChore[];
  /** Medication Station (§4.3). */
  medications?: KioskMedication[];
  medication_logs?: KioskMedLog[];
  /** Skill Levels (§4.4) — earned independence per step. */
  skill_progress?: KioskSkillProgress[];
  /** A kid's stars. Since 0103 a row also says their sea miles so far and their usual day of
   *  stars (lib/voyage.ts); an older server leaves those out. */
  rewards: { child_id: string; points_total: number; miles?: number; per_day?: number }[];
  calm_tools: KioskCalmTool[];
  house_rules?: KioskHouseRule[];
  events: KioskEvent[];
  /** Harbor 3 (0085): calendars shown on the wall (always the full list). */
  calendar_sources?: KioskCalendarSource[];
  store_items: KioskStoreItem[];
  /** Harbor 3 (0090): the family's lists. */
  lists?: KioskList[];
  list_items: KioskListItem[];
  wall_messages: KioskWallMessage[];
  /** Command (Parent Power) — live parent→wall pops + kid→parent asks. */
  wall_commands?: KioskWallCommand[];
  requests?: KioskRequest[];
  reminders: KioskReminder[];
  meals: KioskMeal[];
  /** Harbor 3 (0091): the family's recipes. */
  recipes?: KioskRecipe[];
  /** Harbor 3 (0092): the family's photos (details only). */
  photos?: KioskPhoto[];
  groundings?: KioskGrounding[];
  corners?: KioskCorner[];
  /** 0100: the family's slips of the last 15 days and what's in the bin. Always the COMPLETE
   *  list (never a delta), and never a grown-up's private note. Rules: lib/slips.ts. */
  slips?: Slip[];
  bin_items?: BinItem[];
  /** What slips set off in the last three days, and each kid's days as they were kept (0101).
   *  Both are COMPLETE lists on every pull. */
  consequences?: Consequence[];
  day_grades?: DayGradeRow[];
  /** The color each kid came home from school on, the last two weeks (0102). A COMPLETE list. */
  day_colors?: DayColor[];
  /** Cross-device done-state: recent step/chore completions from ANY device, union-merged
   *  into local progress by the family-tz service day — so a completion on the Lantern checks
   *  off on the wall (and vice versa). `ref` is the step_id or chore_id. */
  completions?: { child_id: string; ref: string; kind: string; at: string }[];
  /** Harbor 3 (0089): who checked off which chore on which family day (≈ the last 10 days). */
  chore_completions?: KioskChoreMark[];
  /** 0096: a grown-up's routine check-offs from every device — always the COMPLETE last two
   *  days (never a delta), so one un-marked on a phone comes off the wall too. */
  person_completions?: { person_id: string; step_id: string; at: string }[];
  /** Hard-deletion tombstones since the cursor — the wall removes these ids. */
  deletions?: { entity: string; entity_id: string }[];
  server_time: string;
};

export type Mutation =
  | { kind: "completion"; op_id: string; child_id: string; step_id: string; points: number; created_at: string }
  | { kind: "person_completion"; op_id: string; person_id: string; step_id: string; created_at: string }
  | {
      kind: "skill_progress";
      child_id: string;
      step_id: string;
      streak: number;
      level_earned: number;
      last_date: string;
      created_at: string;
    }
  | {
      kind: "med_log";
      op_id: string;
      child_id: string;
      medication_id: string;
      dose_date: string;
      dose_time: string | null;
      confirmed_by: string;
      created_at: string;
    }
  | { kind: "chore_done"; op_id: string; child_id: string; chore_id: string; points: number; created_at: string }
  /** Harbor 3 (0089): a chore checked off by anyone (kid or grown-up) for a family day. */
  | { kind: "chore_mark"; op_id: string; member_id: string; chore_id: string; day: string; created_at: string }
  | { kind: "check_in"; child_id: string; feeling: string; note: string | null; created_at: string }
  | {
      kind: "redemption";
      op_id: string;
      child_id: string;
      points: number;
      reason: string;
      store_item_id?: string | null;
      label?: string | null;
      created_at: string;
    }
  | {
      kind: "list_add";
      client_id: string;
      name: string;
      category: string | null;
      list_kind: string;
      /** The list it goes on (0090+ servers); older servers file it by list_kind. */
      list_id?: string | null;
      added_by_label: string | null;
      created_at: string;
    }
  | { kind: "list_check"; id: string; checked: boolean; created_at: string }
  | { kind: "list_remove"; id: string; created_at: string }
  | { kind: "list_clear"; list_id: string; created_at: string }
  | {
      kind: "request";
      op_id: string;
      child_id: string;
      request_kind: string;
      amount: number | null;
      body: string | null;
      created_at: string;
    }
  /** 0100: a kid says a slip is made right. */
  | { kind: "slip_fix"; op_id: string; id: string; created_at: string }
  /** 0100: a grown-up logged a slip at the wall (behind the PIN). */
  | { kind: "slip_add"; op_id: string; id: string; child_id: string; rule_id: string | null; label: string; emoji: string | null; fix: string | null; level?: number; created_at: string };

export type DayProgress = { date: string; completed: string[] };

export type KioskState = {
  deviceSecret: string;
  householdId: string;
  /** 'wall' (full hub, default) or 'outpost' (single-child room device). */
  kind?: string;
  /** For outposts, the bound child this device shows. */
  outpostChildId?: string | null;
  snapshot: KioskSnapshot;
  /** Local SHA-256 of the parent PIN — gates parent-only actions, offline. */
  pinHash: string | null;
  lastSync: string | null;
  /** Points per child (offline-authoritative for display). */
  points: Record<string, number>;
  /** Sea miles per kid as the server last counted them (lib/kiosk/voyage.ts adds the ticks that
   *  haven't been sent yet). Missing until a server that counts miles has answered. */
  miles?: Record<string, number>;
  /** Each kid's usual day of stars, from the server (0 = not enough days yet). */
  pace?: Record<string, number>;
  /** Per-child completion for the current day; resets when the date rolls over. */
  progress: Record<string, DayProgress>;
  /** Per-child trusted-ms of the last local "reset today's checkmarks" — cross-device
   *  completion merges skip any completion at-or-before it, so a reset isn't undone by sync. */
  resetAt?: Record<string, number>;
  /** Per-person (parent/caregiver) completion for the current day — NO points. */
  personProgress?: Record<string, DayProgress>;
  /** When a grown-up's things were checked off today: "<memberId>:<step or chore id>" → ISO time
   *  (lib/kiosk/personDay.ts). Someone who needs the record sees "Done 8:12 AM", not just a tick. */
  doneAt?: { day: string; at: Record<string, string> };
  /** Doses taken today, per child: childId → { date, completed: ["<medId>:<time>"] }. */
  medProgress?: Record<string, DayProgress>;
  /** Skill independence (§4.4), keyed "<childId>:<stepId>" → streak + earned level. */
  skill?: Record<string, { streak: number; level: number; lastDate: string }>;
  /** Transient: the most recent independence level-up, for a calm celebration. */
  lastLevelUp?: { childId: string; stepId: string; level: number; n: number };
  /** Auto-soften (§9.1.3): childId → date the wall dialed them to calm intensity
   *  after a rough Anchor. Honored only for today; auto-restores next morning. */
  autoSoften?: Record<string, string>;
  /** Per-child completion streaks (local-first). childId → { count, lastDate }. */
  streaks?: Record<string, { count: number; lastDate: string }>;
  /** Time integrity (§1.2): wall-clock at the last sync (anchors trusted "now" with
   *  state.lastSync = server time), the last trusted service day, the last observed
   *  wall clock, and whether the clock looks tampered. */
  trustedAt?: number;
  lastTrustedDay?: string;
  lastSeenWall?: number;
  clockSuspect?: boolean;
  /** Skipper's AI thought-bubble lines, cached per child for offline use. Fetched at most once
   *  per family day from /api/ai/skipper (Plus + AI configured); merged with the built-in curated
   *  pool by the Lantern. `day` is the family-tz service day the batch was fetched. */
  skipperLines?: Record<string, { day: string; lines: { text: string; category: string }[] }>;
  /** Harbor Learn — finished lessons waiting to sync (rpc_learn_sync, separate from the core
   *  push/pull), the last Learn state the server sent (grade levels, assignments, per-kid
   *  progress), and when that was (wall-clock ms) so Learn isn't re-fetched on every tick. */
  learnOutbox?: LearnResult[];
  /** Shells earned/spent outside lessons, boat looks and daily chests, waiting to sync. */
  learnEvents?: LearnEvent[];
  learn?: LearnSnapshot | null;
  learnSyncedAt?: number;
  /** Pending mutations to push whenever online. */
  outbox: Mutation[];
  /** Push retries per outbox item (keyed by its op id) — items the server didn't accept or
   *  that failed there stay queued; after a few tries they move to deadLetter. */
  pushTries?: Record<string, number>;
  /** Items the server kept refusing — kept (not silently dropped) for the Debug panel. */
  deadLetter?: Mutation[];
};
