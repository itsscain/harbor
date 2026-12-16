import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { Household } from "@/lib/types";
import {
  tzFromSettings,
  dayKeyInTz,
  minutesIntoDayInTz,
  weekdayInTz,
  formatInTz,
  formatTimeInTz,
  wallTimeToUtcMs,
} from "@/lib/tz";
import { routineForChild, effectiveSchedule } from "@/lib/kiosk/schedule";
import { runsToday, withinWindow, formatClock, eventsForDay } from "@/lib/kiosk/calendar";
import { choreIsFor, choreRunsToday } from "@/lib/kiosk/chores";
import { dayOffOn, dayOffSpan, daysOffFrom, tidyDaysOff } from "@/lib/kiosk/dayOff";
import { routinePhase } from "@/lib/kiosk/personDay";
import { FOCUS_STUCK_FRESH_MS, readHouseMode, requestSummary, requestKindMeta, type HouseModeState } from "@/lib/command";
import { routineEmoji } from "@/lib/routine-emoji";
import type { KioskChore, KioskEvent, KioskRoutine, KioskRoutineOverride, KioskScheduleTemplate } from "@/lib/kiosk/types";
import { groundingInForce, untilWords } from "@/lib/kiosk/grounding";
import { SLIP_OPEN_DAYS, SLIP_WINDOW_DAYS, binOf, binWordsShort, goodDayMinute, openSlips, readSlipSettings, slipsAllowed, slipsOn, tallyDay, type BinItem, type Slip } from "@/lib/slips";
import { countDay, gradeDay, kidScore, lineFor, readScore, scoreOn, type DayGradeRow, type DayLevel, type DayRow, type Grade, type ScoreSettings } from "@/lib/grade";
import { dayCost, readPlan, type Consequence, type Plan } from "@/lib/discipline";
import { chartWeek, colorToday, familyUsesColors, readChart, type ChartDay, type DayColor } from "@/lib/color-chart";
import type { SignalKey } from "@/lib/signal-colors";
import { coachOn, loadSlipRules } from "@/lib/slips-load";
import { loadKidsVoyage } from "@/lib/voyage-load";
import { readVoyage, standing, toNextWords } from "@/lib/voyage";

// The Today screen's view model — "what needs me, how are the kids doing, what's tonight" —
// computed server-side in the FAMILY time zone (not the server's UTC day, which used to reset
// the counts around 8 pm Eastern). Uses the same scheduling seam as the wall so the phone and the
// wall can never disagree about which routine is "now".

type Db = SupabaseClient<Database>;

export type TodayKid = {
  id: string;
  name: string;
  avatar: string | null;
  photo_url: string | null;
  color: string | null;
  stars: number;
  /** Their rank on the voyage (lib/voyage.ts), when the family shows ranks: "Navigator", and
   *  "77 miles to Bosun". */
  rank?: { name: string; next: string } | null;
  status: "calm" | "grounded" | null;
  /** Grounded right now (the status shows "calm" first when both apply). */
  grounded: boolean;
  /** Which day of being grounded this is (1 = since today) — so a switch isn't forgotten on. */
  groundedDay: number | null;
  /** When it ends, if a grown-up set a time: the instant, and how it's said ("6:00 PM", "tomorrow at 8:00 AM"). */
  groundedUntil?: string | null;
  groundedUntilLabel?: string | null;
  routine: {
    id: string;
    name: string;
    emoji: string;
    done: number;
    total: number;
    /** now = open + unfinished · next = opens later today · late = window closed unfinished */
    state: "now" | "next" | "late" | "anytime";
    hint: string | null; // "until 8:00 PM" / "opens 7:00 PM"
  } | null;
  routinesToday: number;
  routinesDone: number;
  chores: { done: number; total: number };
  allDone: boolean;
  /** Slips (0100): today's count, what's still to make right, what's in the bin, what they're
   *  working on, whether they're old enough for slips at all, and what today's slips set off. */
  slips?: { today: number; open: number; bin: string | null; focus: string[]; allowed: boolean; cost: { stars: number; steps: string[] } };
  /** The day's score (lib/grade.ts), when the family has it on: the number as it stands, their
   *  own line, and what the day is called. `grade`/`stars`/`landed` are for the evening job. */
  score?: { pct: number | null; line: number; level: DayLevel | null; doing: string | null; grade: Grade; stars: number; landed: boolean } | null;
  /** Their school color chart, when a grown-up keeps one: the colors, today's, and the week. */
  chart?: { colors: { key: SignalKey; name: string }[]; today: SignalKey | null; week: ChartDay[] } | null;
};

export type NeedItem =
  | {
      kind: "request";
      key: string;
      id: string;
      /** What was asked (screen_time, snack… or grounded_done: "finished everything while grounded"). */
      requestKind: string;
      childName: string;
      childAvatar: string | null;
      childColor: string | null;
      emoji: string;
      summary: string;
      at: string;
    }
  | {
      kind: "med";
      key: string;
      medicationId: string;
      childId: string;
      childName: string;
      name: string;
      dose: string | null;
      time: string;
      timeLabel: string;
      overdue: boolean;
      parentGives: boolean;
    }
  | { kind: "reminder"; key: string; id: string; title: string; overdue: boolean; dueLabel: string }
  | {
      /** A grown-up's routine whose time has passed with something not checked off. */
      kind: "overdue";
      key: string;
      personId: string;
      personName: string;
      personAvatar: string | null;
      personPhoto: string | null;
      personColor: string | null;
      stepId: string;
      label: string;
      /** "Morning · was due by 10:30 AM" */
      dueLabel: string;
      /** How many more things in that routine are still open. */
      more: number;
    };

export type AgendaItem = { id: string; title: string; emoji: string | null; time: string; past: boolean; color: string | null };

/** One thing on a grown-up's list today, and when it was checked off ("8:12 AM"). */
export type GrownupItem = { id: string; kind: "step" | "chore"; label: string; icon: string | null; done: boolean; time: string | null };
export type GrownupGroup = {
  key: string;
  title: string;
  /** now: its time is open · late: its time has passed with things left · any: no set time · later. */
  phase: "now" | "late" | "any" | "later";
  /** "until 9:00 AM" · "was due by 9:00 AM" · "starts at 2:00 PM" */
  hint: string | null;
  items: GrownupItem[];
};
/** A grown-up's day, for whoever is looking after them (or themselves): what's done and when,
 *  what's next, what's late. The same order of things as their page on the wall
 *  (lib/kiosk/personDay.ts). */
export type TodayGrownup = {
  id: string;
  name: string;
  avatar: string | null;
  photo_url: string | null;
  color: string | null;
  done: number;
  total: number;
  next: { label: string; hint: string | null; late: boolean } | null;
  last: { label: string; time: string } | null;
  groups: GrownupGroup[];
};

export type TodayModel = {
  greeting: string;
  familyName: string;
  dateLabel: string;
  /** The family's date today, "YYYY-MM-DD". */
  todayKey: string;
  tz: string;
  needs: NeedItem[];
  kids: TodayKid[];
  /** Days off school: whether today is one (for everyone), and the ones still to come. */
  daysOff: { today: boolean; list: { from: string; to: string; label: string | null; span: string; who: string[] }[] };
  /** Grown-ups with something of their own today (a routine or a chore). */
  grownups: TodayGrownup[];
  today: AgendaItem[];
  tomorrow: AgendaItem[];
  dinner: { title: string; emoji: string | null } | null;
  houseMode: HouseModeState;
  setup: { steps: { label: string; hint: string; cta?: string; done: boolean; href: string; guide?: string }[]; show: boolean };
  /** What the shortcuts say under their names: how many groceries are still to get. */
  shortcuts?: { groceries: number };
  /** Slips: the family's named slips and house rules (what a grown-up taps to log one), and
   *  whether the AI helper is set up. */
  slipRules?: { id: string; kind: string; title: string; detail: string | null; emoji: string | null; level?: number | null; sort_order: number | null }[];
  slipCoach?: boolean;
  /** What a slip sets off in this family, and whether each kid's day is scored. */
  plan?: Plan;
  scoring?: ScoreSettings & { live: boolean };
};

const toMin = (t: string): number => {
  const [h, m] = t.split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};
const hhmm = (t: string): string => t.slice(0, 5);

export async function buildTodayModel(supabase: Db, household: Household, opts?: { forceSetup?: boolean }): Promise<TodayModel> {
  const settings = (household.settings ?? {}) as Record<string, unknown>;
  const tz = tzFromSettings(settings);
  const now = new Date();
  const nowMs = now.getTime();
  const curMin = minutesIntoDayInTz(now, tz);
  const todayKey = dayKeyInTz(now, tz);
  const tomorrow = new Date(nowMs + 86_400_000);
  const tomorrowKey = dayKeyInTz(tomorrow, tz);
  const dow = weekdayInTz(now, tz);
  const startOfDayIso = new Date(wallTimeToUtcMs(`${todayKey}T00:00`, tz)).toISOString();

  const { data: kidRows } = await supabase
    .from("children")
    .select("id, name, avatar, photo_url, color, birthday, settings, sort_order")
    .eq("household_id", household.id)
    .is("deleted_at", null)
    .order("sort_order");
  const kids = kidRows ?? [];
  const kidIds = kids.map((k) => k.id);
  // Slips (0100): the last few days (today's count, what's still to make right), what's in the
  // bin, and the list a grown-up logs from. Counted by lib/slips.ts, as the wall does.
  const [{ data: slipRows }, { data: binRows }, slipRules, slipCoach, { count: slips14 }, { data: gradeRows }, { data: consRows }, { data: colorRows }, sailed] = await Promise.all([
    supabase.from("slips").select("id, child_id, rule_id, label, emoji, fix, level, happened_at, fixed_at, deleted_at").eq("household_id", household.id).is("deleted_at", null).gte("happened_at", new Date(nowMs - (SLIP_OPEN_DAYS + 1) * 86_400_000).toISOString()),
    supabase.from("bin_items").select("id, child_id, name, emoji, reason, ends_at, early_on_fix, started_at, returned_at, returned_how, deleted_at").eq("household_id", household.id).is("deleted_at", null).is("returned_at", null),
    loadSlipRules(supabase, household.id),
    coachOn(household.id),
    supabase.from("slips").select("id", { count: "exact", head: true }).eq("household_id", household.id).is("deleted_at", null).gte("happened_at", new Date(nowMs - SLIP_WINDOW_DAYS * 86_400_000).toISOString()),
    supabase.from("day_grades").select("child_id, day, pct, doing, behavior, done, due, clean, parts, slips, fixed, line, level, stars, final").eq("household_id", household.id).gte("day", dayKeyInTz(new Date(nowMs - 16 * 86_400_000), tz)).order("day"),
    supabase.from("consequences").select("id, child_id, slip_id, kind, stars, back, label, ref_id, rung, day, created_at, undone_at").eq("household_id", household.id).eq("day", todayKey),
    supabase.from("day_colors").select("child_id, day, color").eq("household_id", household.id).gte("day", dayKeyInTz(new Date(nowMs - 8 * 86_400_000), tz)),
    readVoyage(household.settings).on ? loadKidsVoyage(supabase, household.id) : Promise.resolve({} as Awaited<ReturnType<typeof loadKidsVoyage>>),
  ]);
  const dayColors = (colorRows ?? []) as DayColor[];
  const usesColors = familyUsesColors(kids);
  // The day's score: a grown-up's switch, or on by itself while the family is using slips.
  const usingSlips = (slips14 ?? 0) > 0;
  const scoring = readScore(settings);
  const scoreLive = scoreOn(scoring, usingSlips);
  const history = (gradeRows ?? []) as unknown as DayGradeRow[];
  const consequences = (consRows ?? []) as unknown as Consequence[];
  const kidById = new Map(kids.map((k) => [k.id, k]));
  const none = Promise.resolve({ data: [] as never[] });

  const [
    { data: rewards },
    { data: routines },
    { data: templates },
    { data: overrides },
    { data: log },
    { data: chores },
    { data: requests },
    { data: meds },
    { data: medLogs },
    { data: reminders },
    { data: events },
    { data: meals },
    { data: corners },
    { data: groundings },
    { data: pairings },
    { count: storeCount },
    { count: groceryCount },
  ] = await Promise.all([
    kidIds.length ? supabase.from("rewards").select("child_id, points_total").in("child_id", kidIds) : none,
    supabase
      .from("routines")
      .select(
        "id, child_id, person_id, name, type, active, start_time, end_time, days_of_week, scope, assigned_child_ids, schedule_template_id, sort_order, routine_steps(id, deleted_at, is_fun, label, icon, order_index)",
      )
      .eq("household_id", household.id)
      .is("deleted_at", null),
    supabase.from("schedule_templates").select("*").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("routine_child_overrides").select("*").eq("household_id", household.id).is("deleted_at", null),
    kidIds.length
      ? supabase.from("reward_log").select("child_id, step_id, chore_id").in("child_id", kidIds).gte("created_at", startOfDayIso).is("deleted_at", null)
      : none,
    supabase
      .from("chores")
      .select("id, child_id, title, icon, points, days_of_week, rotation_member_ids, assignee_ids, assign_mode, due_date, active, sort_order, requires_approval")
      .eq("household_id", household.id)
      .is("deleted_at", null),
    supabase
      .from("requests")
      .select("id, child_id, kind, amount, body, created_at")
      .eq("household_id", household.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("medications")
      .select("id, child_id, name, dose, schedule_times, days_of_week, parent_administered")
      .eq("household_id", household.id)
      .eq("active", true)
      .is("deleted_at", null),
    supabase.from("medication_logs").select("medication_id, dose_time").eq("household_id", household.id).eq("dose_date", todayKey),
    supabase
      .from("reminders")
      .select("id, title, due_date, snoozed_until")
      .eq("household_id", household.id)
      .eq("done", false)
      .is("deleted_at", null)
      .lte("due_date", todayKey)
      .order("due_date"),
    supabase
      .from("events")
      .select("id, child_id, title, emoji, location, starts_at, ends_at, all_day, is_countdown, person_label, color, responsible_label, recurrence_rule, rrule, exdates, tzid, recurrence_parent_id, recurrence_date, assignee_ids, is_private")
      .eq("household_id", household.id)
      .is("deleted_at", null),
    supabase
      .from("meals")
      .select("date, title, emoji")
      .eq("household_id", household.id)
      .eq("meal_type", "dinner")
      .in("date", [todayKey, tomorrowKey])
      .is("deleted_at", null),
    kidIds.length
      ? supabase.from("corners").select("child_id, started_at, duration_minutes").in("child_id", kidIds).eq("status", "active").is("deleted_at", null)
      : none,
    kidIds.length
      ? supabase.from("groundings").select("child_id, ends_on, ends_at, pause_fun, started_on").in("child_id", kidIds).eq("status", "active").is("deleted_at", null)
      : none,
    supabase.from("device_pairings").select("status").eq("household_id", household.id),
    supabase.from("store_items").select("id", { count: "exact", head: true }).eq("household_id", household.id).is("deleted_at", null),
    supabase.from("list_items").select("id", { count: "exact", head: true }).eq("household_id", household.id).eq("list_kind", "grocery").eq("checked", false).is("deleted_at", null),
  ]);

  const doneByKid = new Map<string, Set<string>>();
  for (const l of log ?? []) {
    const ref = l.step_id ?? l.chore_id;
    if (!ref) continue;
    if (!doneByKid.has(l.child_id)) doneByKid.set(l.child_id, new Set());
    doneByKid.get(l.child_id)!.add(ref);
  }
  // (A chore that earns no stars leaves no star record: a make-up job, say. Its completion does.)
  if (kidIds.length) {
    const { data: kidChoresDone } = await supabase.from("chore_completions").select("chore_id, member_id").eq("household_id", household.id).eq("day", todayKey).is("deleted_at", null).in("member_id", kidIds);
    for (const m of kidChoresDone ?? []) {
      if (!doneByKid.has(m.member_id)) doneByKid.set(m.member_id, new Set());
      doneByKid.get(m.member_id)!.add(m.chore_id);
    }
  }
  const pointsBy = new Map((rewards ?? []).map((r) => [r.child_id, r.points_total]));
  const calmKids = new Set(
    (corners ?? [])
      .filter((c) => new Date(c.started_at).getTime() + (c.duration_minutes ?? 5) * 60_000 > nowMs)
      .map((c) => c.child_id),
  );
  const activeGroundings = (groundings ?? []).filter((g) => groundingInForce(g, nowMs, todayKey));
  const groundedUntil = new Map(activeGroundings.filter((g) => g.ends_at).map((g) => [g.child_id, g.ends_at as string]));
  const groundedKids = new Set(activeGroundings.map((g) => g.child_id));
  const groundedSince = new Map(activeGroundings.filter((g) => g.started_on).map((g) => [g.child_id, g.started_on as string]));
  // Grounded kids' fun steps are paused on the wall, so they don't count here either.
  const funPausedKids = new Set(activeGroundings.filter((g) => g.pause_fun !== false).map((g) => g.child_id));
  // (With the kids' settings and who's grounded, so a grounded kid's earlier bedtime shows here too.)
  const snap = {
    schedule_templates: (templates ?? []) as unknown as KioskScheduleTemplate[],
    routine_child_overrides: (overrides ?? []) as unknown as KioskRoutineOverride[],
    children: kids,
    grounded: [...groundedKids],
  };
  // Whose turn a shared chore is depends on everyone it rotates through — grown-ups too.
  const { data: peopleRows } = await supabase
    .from("people")
    .select("id, name, avatar, photo_url, color")
    .eq("household_id", household.id)
    .is("deleted_at", null)
    .order("sort_order");
  const people = peopleRows ?? [];
  const validIds = new Set([...kidIds, ...people.map((p) => p.id)]);

  // ── Grown-ups now ─────────────────────────────────────────────────────────
  // What each one has checked off today, and when (their routine steps and their chores).
  const [{ data: personDone }, { data: personChores }] = people.length
    ? await Promise.all([
        supabase.from("person_completions").select("person_id, step_id, created_at").eq("household_id", household.id).gte("created_at", startOfDayIso),
        supabase
          .from("chore_completions")
          .select("chore_id, member_id, created_at")
          .eq("household_id", household.id)
          .eq("day", todayKey)
          .is("deleted_at", null)
          .in("member_id", people.map((p) => p.id)),
      ])
    : [{ data: [] as { person_id: string; step_id: string | null; created_at: string }[] }, { data: [] as { chore_id: string; member_id: string; created_at: string }[] }];
  const grownups: TodayGrownup[] = people
    .map((p): TodayGrownup => {
      const at = new Map<string, string>();
      for (const d of personDone ?? []) if (d.person_id === p.id && d.step_id) at.set(d.step_id, d.created_at);
      for (const m of personChores ?? []) if (m.member_id === p.id) at.set(m.chore_id, m.created_at);
      const item = (id: string, kind: GrownupItem["kind"], label: string, icon: string | null): GrownupItem => ({
        id,
        kind,
        label,
        icon,
        done: at.has(id),
        time: at.has(id) ? formatTimeInTz(new Date(at.get(id)!), tz) : null,
      });
      const groups: (GrownupGroup & { start: number | null })[] = (routines ?? [])
        .filter((r) => r.active && r.person_id === p.id && runsToday(r.days_of_week as number[] | null, tz, now))
        .map((r) => {
          const steps = ((r.routine_steps ?? []) as { id: string; deleted_at: string | null; label: string; icon: string | null; order_index: number }[])
            .filter((s) => !s.deleted_at)
            .sort((a, b) => a.order_index - b.order_index);
          const start = r.start_time ? toMin(r.start_time) : null;
          const end = r.end_time ? toMin(r.end_time) : null;
          const timed = start != null && end != null && end > start;
          const phase = routinePhase(start, end, curMin);
          const items = steps.map((s) => item(s.id, "step", s.label, s.icon));
          const open = items.some((i) => !i.done);
          const hint =
            phase === "later" ? `starts at ${formatClock(r.start_time!)}` : !timed || !open ? null : phase === "now" ? `until ${formatClock(r.end_time!)}` : `was due by ${formatClock(r.end_time!)}`;
          return { key: r.id, title: r.name, phase, hint, items, start };
        })
        .filter((g) => g.items.length > 0)
        .sort((a, b) => (a.start ?? 1e6) - (b.start ?? 1e6));
      const mine = ((chores ?? []) as unknown as KioskChore[]).filter((c) => choreRunsToday(c, tz, now) && choreIsFor(c, p.id, validIds, todayKey));
      if (mine.length) groups.push({ key: "chores", title: "Chores", phase: "any", hint: null, start: null, items: mine.map((c) => item(c.id, "chore", c.title, c.icon ?? null)) });

      const all = groups.flatMap((g) => g.items);
      let next: TodayGrownup["next"] = null;
      for (const phase of ["now", "late", "any", "later"] as const) {
        const g = groups.find((x) => x.phase === phase && x.items.some((i) => !i.done));
        if (g) {
          next = { label: g.items.find((i) => !i.done)!.label, hint: g.hint, late: phase === "late" };
          break;
        }
      }
      const lastId = [...at.entries()].filter(([id]) => all.some((i) => i.id === id)).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))[0]?.[0];
      const lastItem = all.find((i) => i.id === lastId);
      return {
        ...p,
        done: all.filter((i) => i.done).length,
        total: all.length,
        next,
        last: lastItem?.time ? { label: lastItem.label, time: lastItem.time } : null,
        groups: groups.map((g) => ({ key: g.key, title: g.title, phase: g.phase, hint: g.hint, items: g.items })),
      };
    })
    .filter((g) => g.total > 0);

  // Days off (no school today, a break): school-day routines rest, weekend ones run.
  const daysOff = tidyDaysOff(daysOffFrom(settings), todayKey);

  // ── Kids now ──────────────────────────────────────────────────────────────
  const todayKids: TodayKid[] = kids.map((k) => {
    const done = doneByKid.get(k.id) ?? new Set<string>();
    const mine = (routines ?? [])
      .filter((r) => r.active && !r.person_id && routineForChild(r as unknown as KioskRoutine, k.id))
      .map((r) => {
        const eff = effectiveSchedule(r as unknown as KioskRoutine, k.id, snap);
        const stepIds = ((r.routine_steps ?? []) as { id: string; deleted_at: string | null; is_fun?: boolean }[])
          .filter((s) => !s.deleted_at && !(funPausedKids.has(k.id) && s.is_fun))
          .map((s) => s.id);
        return { r, eff, total: stepIds.length, done: stepIds.filter((id) => done.has(id)).length };
      })
      .filter((x) => !x.eff.disabled && x.total > 0 && runsToday(x.eff.days_of_week, tz, now, { list: daysOff, childId: k.id }))
      .sort((a, b) => toMin(a.eff.start_time ?? "00:00") - toMin(b.eff.start_time ?? "00:00"));

    const unfinished = mine.filter((x) => x.done < x.total);
    const windowed = (x: (typeof mine)[number]) => !!(x.eff.start_time || x.eff.end_time);
    const openNow = unfinished.find((x) => windowed(x) && withinWindow(x.eff, nowMs, tz));
    const anytime = unfinished.find((x) => !windowed(x));
    const nextUp = unfinished.find((x) => x.eff.start_time && toMin(x.eff.start_time) > curMin);
    const late = [...unfinished].reverse().find((x) => windowed(x) && !withinWindow(x.eff, nowMs, tz));
    const pick = openNow ?? anytime ?? nextUp ?? late ?? null;
    let routine: TodayKid["routine"] = null;
    if (pick) {
      const state = pick === openNow ? "now" : pick === anytime ? "anytime" : pick === nextUp ? "next" : "late";
      const hint =
        state === "now" && pick.eff.end_time
          ? `until ${formatClock(pick.eff.end_time)}`
          : state === "next" && pick.eff.start_time
            ? `opens ${formatClock(pick.eff.start_time)}`
            : state === "late"
              ? "time's up"
              : null;
      routine = { id: pick.r.id, name: pick.r.name, emoji: routineEmoji(pick.r), done: pick.done, total: pick.total, state, hint };
    }

    const myChores = ((chores ?? []) as unknown as KioskChore[]).filter(
      (c) => choreRunsToday(c, tz, now) && choreIsFor(c, k.id, validIds, todayKey),
    );
    const choresDone = myChores.filter((c) => done.has(c.id)).length;

    // The day's score, from the same counts (lib/grade.ts).
    let score: TodayKid["score"] = null;
    if (scoreLive && slipsAllowed(k.birthday, nowMs)) {
      const closing = curMin >= goodDayMinute(k.settings);
      const rows: DayRow[] = mine.map((x) => ({
        total: x.total,
        done: x.done,
        state: x.done >= x.total ? "done" : !windowed(x) ? "anytime" : withinWindow(x.eff, nowMs, tz) ? "now" : x.eff.start_time && toMin(x.eff.start_time) > curMin ? "later" : "earlier",
      }));
      const counts = countDay(rows, myChores.map((c) => ({ done: done.has(c.id) })), closing);
      const grade = gradeDay({ ...counts, slips: slipsOn((slipRows ?? []) as Slip[], k.id, todayKey, tz), nowMin: curMin, closing, tz, behavior: usingSlips });
      const s = kidScore(grade, lineFor(k.settings, history, k.id, todayKey), scoring, closing);
      score = { pct: grade.pct, line: s.line, level: s.level, doing: grade.due > 0 ? `${grade.done} of ${grade.due}` : null, grade, stars: s.stars, landed: closing };
    }

    return {
      id: k.id,
      name: k.name,
      avatar: k.avatar,
      photo_url: k.photo_url,
      color: k.color,
      stars: pointsBy.get(k.id) ?? 0,
      rank: sailed[k.id] ? ((s) => ({ name: s.rank.name, next: toNextWords(s) }))(standing(sailed[k.id].miles)) : null,
      status: calmKids.has(k.id) ? "calm" : groundedKids.has(k.id) ? "grounded" : null,
      grounded: groundedKids.has(k.id),
      groundedUntil: groundedUntil.get(k.id) ?? null,
      groundedUntilLabel: groundedUntil.has(k.id) ? untilWords(Date.parse(groundedUntil.get(k.id)!), nowMs, tz) : null,
      groundedDay: groundedSince.has(k.id) ? Math.max(1, Math.round((Date.parse(`${todayKey}T12:00:00Z`) - Date.parse(`${groundedSince.get(k.id)}T12:00:00Z`)) / 86_400_000) + 1) : null,
      slips: (() => {
        const set = readSlipSettings(k.settings);
        const tally = tallyDay((slipRows ?? []) as Slip[], k.id, todayKey, tz);
        const held = binOf((binRows ?? []) as BinItem[], k.id, { slips: (slipRows ?? []) as Slip[], now: nowMs });
        const cost = dayCost(consequences, k.id, todayKey);
        return {
          today: tally.count,
          open: openSlips((slipRows ?? []) as Slip[], k.id, nowMs).length,
          bin: held.length ? `${held.map((b) => b.item.name).join(" and ")} in the bin, ${binWordsShort(held[0], nowMs, tz).split(",")[0]}` : null,
          focus: set.focus,
          allowed: slipsAllowed(k.birthday, nowMs),
          cost: { stars: cost.stars, steps: cost.steps.map((c) => c.label) },
        };
      })(),
      score,
      chart: (() => {
        const chart = readChart(k.settings, usesColors);
        return chart.on ? { colors: chart.colors.map((x) => ({ key: x.key, name: x.name })), today: colorToday(dayColors, k.id, todayKey), week: chartWeek(dayColors, k.id, todayKey) } : null;
      })(),
      routine,
      routinesToday: mine.length,
      routinesDone: mine.length - unfinished.length,
      chores: { done: choresDone, total: myChores.length },
      allDone: mine.length > 0 && unfinished.length === 0 && choresDone === myChores.length,
    };
  });

  // ── Needs you ─────────────────────────────────────────────────────────────
  const needs: NeedItem[] = [];
  // A grown-up's routine that's run past its time comes first: it's the one a caregiver came for.
  for (const g of grownups) {
    for (const group of g.groups) {
      if (group.phase !== "late") continue;
      const open = group.items.filter((i) => !i.done && i.kind === "step");
      if (!open.length) continue;
      needs.push({
        kind: "overdue",
        key: `late:${g.id}:${open[0].id}`,
        personId: g.id,
        personName: g.name,
        personAvatar: g.avatar,
        personPhoto: g.photo_url,
        personColor: g.color,
        stepId: open[0].id,
        label: open[0].label,
        dueLabel: `${group.title} · ${group.hint ?? "running late"}`,
        more: open.length - 1,
      });
    }
  }
  for (const r of requests ?? []) {
    // (A "stuck on a step" notice from the wall is only news for a while.)
    if (r.kind === "focus_stuck" && Date.now() - Date.parse(r.created_at) > FOCUS_STUCK_FRESH_MS) continue;
    const kid = kidById.get(r.child_id);
    needs.push({
      kind: "request",
      key: `req:${r.id}`,
      id: r.id,
      requestKind: r.kind,
      childName: kid?.name ?? "A child",
      childAvatar: kid?.avatar ?? null,
      childColor: kid?.color ?? null,
      emoji: requestKindMeta(r.kind).emoji,
      summary: requestSummary(r.kind, r.amount, r.body),
      at: r.created_at,
    });
  }
  const taken = new Set((medLogs ?? []).map((l) => `${l.medication_id}:${hhmm(l.dose_time ?? "")}`));
  for (const m of meds ?? []) {
    const days = (m.days_of_week as number[] | null) ?? null;
    if (days && days.length && !days.includes(dow)) continue;
    const kid = kidById.get(m.child_id);
    if (!kid) continue;
    for (const raw of (m.schedule_times as string[] | null) ?? []) {
      const t = hhmm(raw);
      if (!/^\d{2}:\d{2}$/.test(t) || taken.has(`${m.id}:${t}`)) continue;
      const mins = toMin(t);
      if (mins > curMin + 30) continue; // not due yet
      needs.push({
        kind: "med",
        key: `med:${m.id}:${t}`,
        medicationId: m.id,
        childId: m.child_id,
        childName: kid.name,
        name: m.name,
        dose: m.dose,
        time: t,
        timeLabel: formatClock(t),
        overdue: mins < curMin - 60,
        parentGives: m.parent_administered === true,
      });
    }
  }
  for (const r of reminders ?? []) {
    if (r.snoozed_until && r.snoozed_until > todayKey) continue;
    const overdue = r.due_date < todayKey;
    needs.push({
      kind: "reminder",
      key: `rem:${r.id}`,
      id: r.id,
      title: r.title,
      overdue,
      dueLabel: overdue ? `was due ${formatInTz(new Date(`${r.due_date}T12:00:00Z`), "UTC", { month: "short", day: "numeric" })}` : "today",
    });
  }

  // ── Today & tonight ───────────────────────────────────────────────────────
  const evts = (events ?? []) as unknown as KioskEvent[];
  const colorOf = (e: KioskEvent) => (e.child_id ? kidById.get(e.child_id)?.color ?? e.color : e.color) ?? null;
  const toAgenda = (e: KioskEvent, isToday: boolean): AgendaItem => {
    const startMin = e.all_day ? -1 : minutesIntoDayInTz(new Date(e.starts_at), tz);
    return {
      id: e.id,
      title: e.title,
      emoji: e.emoji,
      time: e.all_day ? "All day" : formatTimeInTz(new Date(e.starts_at), tz),
      past: isToday && !e.all_day && startMin < curMin - 30,
      color: colorOf(e),
    };
  };
  const dinnerRow = (meals ?? []).find((m) => m.date === todayKey) ?? null;

  // ── Setup ─────────────────────────────────────────────────────────────────
  // A home without kids (a grandparent's wall, a couple) sets up its grown-ups instead.
  const noKids = kids.length === 0 && people.length > 0;
  const steps = [
    noKids
      ? { label: "Add who lives here", hint: "A name, a picture and a color for each person.", cta: "Add someone", done: true, href: "/app/family", guide: "family" }
      : { label: "Add your family", hint: "Kids, or a grown-up who wants a routine. Each gets a color and a face.", cta: "Add someone", done: kids.length > 0, href: "/app/children", guide: "family" },
    {
      label: "Give them a routine",
      hint: noKids ? "Morning, pills, meals. Give it a time of day and the wall rings softly when it starts." : "Morning, after school, bedtime. Start from a ready-made one and change any step.",
      cta: "Make a routine",
      done: (routines ?? []).some((r) => (noKids ? !!r.person_id : !r.person_id)),
      href: noKids ? "/app/family" : kids[0] ? `/app/children/${kids[0].id}?tab=routines` : "/app/children",
      guide: noKids ? "grandparent" : "routine",
    },
    ...(noKids ? [] : [{ label: "Add a reward", hint: "Something to spend stars on: a movie night, a later bedtime, a trip for ice cream.", cta: "Add a reward", done: (storeCount ?? 0) > 0, href: "/app/store", guide: "reward" }]),
    { label: "Set a wall PIN", hint: "Four numbers that keep settings, and everyone's stars, safe from little hands.", cta: "Set the PIN", done: !!household.parent_pin_hash, href: "/app/settings?open=pin", guide: "pin" },
    { label: "Connect your wall", hint: "Put your family on the tablet. It takes about a minute.", cta: "Connect a tablet", done: (pairings ?? []).some((p) => p.status === "paired"), href: "/app/devices?add=1", guide: "wall" },
  ];
  const showSetup = (settings.onboardingDismissed !== true || !!opts?.forceSetup) && !steps.every((s) => s.done);

  const hour = Math.floor(curMin / 60);
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return {
    greeting,
    familyName: household.name,
    dateLabel: formatInTz(now, tz, { weekday: "long", month: "long", day: "numeric" }),
    todayKey,
    tz,
    needs,
    kids: todayKids,
    slipRules,
    slipCoach,
    plan: readPlan(settings),
    scoring: { ...scoring, live: scoreLive },
    daysOff: {
      today: !!dayOffOn(daysOff, todayKey),
      list: daysOff.map((d) => ({ from: d.from, to: d.to, label: d.label ?? null, span: dayOffSpan(d, todayKey), who: (d.who ?? []).map((id) => kidById.get(id)?.name ?? "").filter(Boolean) })),
    },
    grownups,
    today: eventsForDay(evts, now, tz).map((e) => toAgenda(e, true)),
    tomorrow: eventsForDay(evts, tomorrow, tz)
      .slice(0, 3)
      .map((e) => toAgenda(e, false)),
    dinner: dinnerRow ? { title: dinnerRow.title, emoji: dinnerRow.emoji } : null,
    houseMode: readHouseMode(settings, now),
    setup: { steps, show: showSetup },
    shortcuts: { groceries: groceryCount ?? 0 },
  };
}
