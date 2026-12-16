import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { Household } from "@/lib/types";
import { buildTodayModel } from "@/lib/today";
import { CONSEQUENCE_COLS, GRADE_COLS, type RuleRow } from "@/lib/slips-load";
import { dayKeyInTz } from "@/lib/tz";
import { firstName } from "@/lib/members";
import { goodDayMinute, readSlipSettings, slipsOnBoard } from "@/lib/slips";
import { ageOn, easeSigns, typicalStep, type Consequence, type EaseSign, type Plan } from "@/lib/discipline";
import type { DayGradeRow, DayLevel, ScoreSettings } from "@/lib/grade";

type Db = SupabaseClient<Database>;

/** The Behavior page: every kid's day in one place (slips, what they set off, the score), the
 *  family's plan, and the signs that a plan is too much for one of them. Counted by the same
 *  rules as everywhere else: lib/today.ts, lib/grade.ts, lib/discipline.ts. */
export type BehaviorKid = {
  id: string;
  name: string;
  avatar: string | null;
  photo_url: string | null;
  color: string | null;
  /** Old enough for slips. */
  allowed: boolean;
  age: number | null;
  hasThings: boolean;
  /** The minute of the family's day their evening check comes. */
  checkAt: number;
  slips: { today: number; open: number; bin: string | null; focus: string[] };
  score: { pct: number | null; line: number; level: DayLevel | null; doing: string | null } | null;
  /** What today's slips set off, still standing. */
  consequences: Consequence[];
  /** Their newest slip today (a step given by hand hangs on it), or null. */
  lastSlip: string | null;
  signs: EaseSign[];
};

export type BehaviorData = {
  now: number;
  tz: string;
  kids: BehaviorKid[];
  plan: Plan;
  /** What one finished step usually earns in this family. */
  step: number;
  scoring: ScoreSettings & { live: boolean };
  rules: RuleRow[];
  coach: boolean;
  onBoard: boolean;
  /** The last 7 days, the whole family: slips logged, and times stars were given by hand. */
  week: { slips: number; praise: number };
};

export async function loadBehavior(supabase: Db, household: Household): Promise<BehaviorData> {
  const model = await buildTodayModel(supabase, household);
  const now = Date.now();
  const tz = model.tz;
  const todayKey = model.todayKey;
  const ids = model.kids.map((k) => k.id);
  const week = new Date(now - 7 * 86_400_000).toISOString();
  const none = Promise.resolve({ data: [] as never[] });
  const [{ data: kidRows }, { data: cons }, { data: grades }, { data: slips7 }, { data: praise7 }, { data: earned }, { data: todays }] = await Promise.all([
    ids.length ? supabase.from("children").select("id, birthday, settings").in("id", ids) : none,
    supabase.from("consequences").select(CONSEQUENCE_COLS).eq("household_id", household.id).gte("created_at", new Date(now - 9 * 86_400_000).toISOString()).order("created_at"),
    supabase.from("day_grades").select(GRADE_COLS).eq("household_id", household.id).gte("day", dayKeyInTz(now - 16 * 86_400_000, tz)).order("day"),
    supabase.from("slips").select("id, child_id, happened_at").eq("household_id", household.id).is("deleted_at", null).gte("happened_at", week).order("happened_at", { ascending: false }),
    ids.length ? supabase.from("reward_log").select("child_id").in("child_id", ids).gt("delta", 0).like("reason", "adjust:%").is("deleted_at", null).gte("created_at", week) : none,
    ids.length ? supabase.from("reward_log").select("delta, reason").in("child_id", ids).in("reason", ["step", "chore"]).gt("delta", 0).is("deleted_at", null).gte("created_at", new Date(now - 14 * 86_400_000).toISOString()).limit(3000) : none,
    supabase.from("slips").select("id, child_id, happened_at").eq("household_id", household.id).is("deleted_at", null).gte("happened_at", new Date(now - 26 * 3_600_000).toISOString()).order("happened_at", { ascending: false }),
  ]);
  const plan = model.plan!;
  const consequences = (cons ?? []) as unknown as Consequence[];
  const history = (grades ?? []) as unknown as DayGradeRow[];
  const byId = new Map((kidRows ?? []).map((k) => [k.id, k]));
  const count = (rows: { child_id: string }[] | null, id: string) => (rows ?? []).filter((r) => r.child_id === id).length;

  const kids: BehaviorKid[] = model.kids.map((k) => {
    const row = byId.get(k.id);
    return {
      id: k.id,
      name: k.name,
      avatar: k.avatar,
      photo_url: k.photo_url,
      color: k.color,
      allowed: k.slips?.allowed ?? true,
      age: ageOn(row?.birthday, now),
      hasThings: readSlipSettings(row?.settings).things.length > 0,
      checkAt: goodDayMinute(row?.settings),
      slips: { today: k.slips?.today ?? 0, open: k.slips?.open ?? 0, bin: k.slips?.bin ?? null, focus: k.slips?.focus ?? [] },
      score: k.score ? { pct: k.score.pct, line: k.score.line, level: k.score.level, doing: k.score.doing } : null,
      consequences: consequences.filter((c) => c.child_id === k.id && c.day === todayKey && !c.undone_at),
      lastSlip: (todays ?? []).find((s) => s.child_id === k.id && dayKeyInTz(Date.parse(s.happened_at), tz) === todayKey)?.id ?? null,
      signs: easeSigns({ name: firstName(k.name), grades: history, consequences, childId: k.id, todayKey, plan, slips7: count(slips7, k.id), praise7: count(praise7, k.id) }),
    };
  });

  return {
    now,
    tz,
    kids,
    plan,
    step: typicalStep(earned ?? []),
    scoring: model.scoring!,
    rules: (model.slipRules ?? []) as RuleRow[],
    coach: model.slipCoach === true,
    onBoard: slipsOnBoard(household.settings),
    week: { slips: (slips7 ?? []).length, praise: (praise7 ?? []).length },
  };
}
