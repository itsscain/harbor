import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getHouseholdAi } from "@/lib/ai/anthropic";
import { serverEnv } from "@/lib/env";
import { tzFromSettings } from "@/lib/tz";
import { SLIP_WINDOW_DAYS, goodDayMinute, readSlipSettings, slipsAllowed, slipsOnBoard, type BinItem, type Slip, type SlipSettings } from "@/lib/slips";

type Db = SupabaseClient<Database>;
type Household = { id: string; settings: unknown };

export type SlipRow = Slip & { note: string | null };
export type RuleRow = { id: string; kind: string; title: string; detail: string | null; emoji: string | null; sort_order: number | null };

/** Everything a kid's Slips tab needs. The rules that read it (good days, what's still to make
 *  right, when a thing is back, the patterns) are lib/slips.ts, the same ones the wall uses. */
export type KidSlipsData = {
  /** When this was loaded: the page counts from it, so server and browser agree. */
  now: number;
  tz: string;
  kid: { id: string; name: string };
  /** Old enough for slips. */
  allowed: boolean;
  settings: SlipSettings;
  /** The minute of the family's day a good day pays off for this kid. */
  landsAt: number;
  /** The last two weeks (and a day), newest first. */
  slips: SlipRow[];
  /** In the bin, or back in the last two days. */
  bin: BinItem[];
  /** The family's named slips and house rules. */
  rules: RuleRow[];
  /** The routines this kid follows (a slip that keeps happening can become a step on one). */
  routines: { id: string; name: string }[];
  /** Stars given by hand in the last 7 days ("caught doing it right" and the like). */
  praise: number;
  /** The AI helper is set up. */
  coach: boolean;
  /** The family switched slips on for the wall's Today board. */
  onBoard: boolean;
};

/** Is the slips coach available to this family (their own key, or the server's)? */
export async function coachOn(householdId: string): Promise<boolean> {
  if (serverEnv.anthropicApiKey) return true;
  try {
    return (await getHouseholdAi(householdId))?.enabled === true;
  } catch {
    return false;
  }
}

/** The family's named slips and house rules, in their order. */
export async function loadSlipRules(supabase: Db, householdId: string): Promise<RuleRow[]> {
  const { data } = await supabase.from("house_rules").select("id, kind, title, detail, emoji, sort_order").eq("household_id", householdId).is("deleted_at", null).in("kind", ["rule", "slip"]).order("sort_order");
  return (data ?? []) as RuleRow[];
}

export async function loadKidSlips(supabase: Db, household: Household, kidId: string): Promise<KidSlipsData | null> {
  const now = Date.now();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  const { data: kid } = await supabase.from("children").select("id, name, birthday, settings").eq("id", kidId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
  if (!kid) return null;
  const since = new Date(now - (SLIP_WINDOW_DAYS + 1) * 86_400_000).toISOString();
  const [{ data: slips }, { data: bin }, rules, { data: routines }, { count: praise }, coach] = await Promise.all([
    supabase.from("slips").select("id, child_id, rule_id, label, emoji, fix, note, happened_at, fixed_at, fixed_by, sent_back_at, via, deleted_at").eq("child_id", kid.id).is("deleted_at", null).gte("happened_at", since).order("happened_at", { ascending: false }),
    supabase
      .from("bin_items")
      .select("id, child_id, name, emoji, reason, ends_at, early_on_fix, started_at, returned_at, returned_how, deleted_at")
      .eq("child_id", kid.id)
      .is("deleted_at", null)
      .or(`returned_at.is.null,returned_at.gte.${new Date(now - 2 * 86_400_000).toISOString()}`)
      .order("started_at"),
    loadSlipRules(supabase, household.id),
    supabase.from("routines").select("id, name, child_id, scope, assigned_child_ids, active, start_time, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase
      .from("reward_log")
      .select("id", { count: "exact", head: true })
      .eq("child_id", kid.id)
      .is("deleted_at", null)
      .gt("delta", 0)
      .like("reason", "adjust:%")
      .gte("created_at", new Date(now - 7 * 86_400_000).toISOString()),
    coachOn(household.id),
  ]);
  type R = { id: string; name: string; child_id: string | null; scope: string | null; assigned_child_ids: string[] | null; active: boolean | null; start_time: string | null; sort_order: number | null };
  return {
    now,
    tz,
    kid: { id: kid.id, name: kid.name },
    allowed: slipsAllowed(kid.birthday, now),
    settings: readSlipSettings(kid.settings),
    landsAt: goodDayMinute(kid.settings),
    slips: (slips ?? []) as SlipRow[],
    bin: (bin ?? []) as BinItem[],
    rules,
    routines: ((routines ?? []) as unknown as R[])
      .filter((r) => r.active !== false && (r.child_id === kid.id || (r.scope === "shared" && (r.assigned_child_ids ?? []).includes(kid.id))))
      .sort((a, b) => (a.start_time ?? "99").localeCompare(b.start_time ?? "99") || (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((r) => ({ id: r.id, name: r.name })),
    praise: praise ?? 0,
    coach,
    onBoard: slipsOnBoard(household.settings),
  };
}
