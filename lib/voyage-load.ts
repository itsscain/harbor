import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { stepWorth } from "@/lib/voyage";

// The voyage, read for the phone and the server jobs (rules: lib/voyage.ts; the counting is the
// database's own, migration 0103, so a wall, a phone and the pulse can't disagree).

type Db = SupabaseClient<Database>;

/** A kid's sea miles so far, and their usual day of stars (0 = not enough days to say). */
export type KidVoyage = { miles: number; perDay: number };

/** Every kid of a family. Empty when the database can't say (never a reason to fail a page). */
export async function loadKidsVoyage(supabase: Db, householdId: string): Promise<Record<string, KidVoyage>> {
  try {
    const { data, error } = await supabase.rpc("rpc_kids_voyage", { p_household: householdId });
    if (error || !data) return {};
    return Object.fromEntries(data.map((r) => [r.child_id, { miles: r.miles ?? 0, perDay: r.per_day ?? 0 }]));
  } catch {
    return {};
  }
}

/** What a finished step is worth in this house (the same rule the wall uses on its routines). */
export async function loadStepWorth(supabase: Db, householdId: string): Promise<number> {
  try {
    const { data } = await supabase.from("routines").select("routine_steps(reward_points, deleted_at)").eq("household_id", householdId).is("deleted_at", null);
    const points = (data ?? []).flatMap((r) => ((r.routine_steps ?? []) as { reward_points: number | null; deleted_at: string | null }[]).filter((s) => !s.deleted_at).map((s) => s.reward_points ?? 0));
    return stepWorth(points);
  } catch {
    return 1;
  }
}
