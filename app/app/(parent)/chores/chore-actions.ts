"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { dayKeyInTz, tzFromSettings } from "@/lib/tz";

// Harbor 3 · P3 — the family's chores from the phone: any mix of kids and grown-ups, each /
// take turns / anyone, repeating days or one date. Ticking one off uses the same server rule the
// wall does (rpc_mark_chore → chore_mark_apply): kids earn its stars, grown-ups don't, an
// "anyone" chore is done once a day, and unticking takes the stars back.

export type ChoreResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

const clip = (v: unknown, max: number): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};
const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

async function ctx() {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  return { household, supabase: await createClient(), tz };
}

function touch() {
  revalidatePath("/app/chores");
  revalidatePath("/app");
  revalidatePath("/app/children", "layout");
}

/** Only real members of this family (kids or grown-ups), each once, in the order picked. */
async function validMembers(supabase: Awaited<ReturnType<typeof createClient>>, householdId: string, ids: string[]) {
  const want = [...new Set(ids.filter(isUuid))].slice(0, 30);
  if (!want.length) return [];
  const [{ data: kids }, { data: people }] = await Promise.all([
    supabase.from("children").select("id").eq("household_id", householdId).in("id", want),
    supabase.from("people").select("id").eq("household_id", householdId).in("id", want),
  ]);
  const ok = new Set([...(kids ?? []), ...(people ?? [])].map((r) => r.id));
  return want.filter((id) => ok.has(id));
}

/** Add (no id) or change a chore. */
export async function saveFamilyChore(id: string | null, formData: FormData): Promise<ChoreResult> {
  const { household, supabase } = await ctx();
  const title = clip(formData.get("title"), 80);
  if (!title) return { ok: false, error: "Give the chore a name." };
  const who = await validMembers(supabase, household.id, formData.getAll("who").map(String));
  let mode = String(formData.get("mode") ?? "each");
  if (!["each", "rotate", "anyone"].includes(mode)) mode = "each";
  if (mode !== "anyone" && who.length === 0) return { ok: false, error: "Pick who does it — or choose “Whoever gets to it”." };
  if (mode === "rotate" && who.length < 2) mode = "each";

  const once = formData.get("when") === "once";
  const dueDate = clip(formData.get("due_date"), 10);
  if (once && !(dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate))) return { ok: false, error: "Pick the day for a one-time chore." };
  const days = [...new Set(formData.getAll("days").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
  const points = Math.max(0, Math.min(50, Math.round(Number(formData.get("points") ?? 0)) || 0));

  const row = {
    title,
    icon: clip(formData.get("icon"), 8) ?? "✅",
    points,
    assignee_ids: who,
    assign_mode: mode,
    due_date: once ? dueDate : null,
    days_of_week: once || days.length === 0 || days.length === 7 ? null : days,
    requires_approval: formData.get("requires_approval") === "on",
  };

  if (!id) {
    const { data: last } = await supabase
      .from("chores")
      .select("sort_order")
      .eq("household_id", household.id)
      .order("sort_order", { ascending: false })
      .limit(1);
    const { data, error } = await supabase
      .from("chores")
      .insert({ ...row, household_id: household.id, active: true, sort_order: ((last?.[0]?.sort_order as number) ?? -1) + 1 })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Couldn't add that chore. Try again." };
    touch();
    return { ok: true, id: data.id, message: `${title} added` };
  }
  const { error } = await supabase.from("chores").update(row).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save that chore." };
  touch();
  return { ok: true, message: "Chore saved" };
}

export async function deleteFamilyChore(id: string): Promise<ChoreResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("chores").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that chore." };
  touch();
  return { ok: true, message: "Chore removed" };
}

export async function restoreFamilyChore(id: string): Promise<ChoreResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("chores").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Back" };
}

/** Tick (or untick) a chore for one person today. */
export async function markFamilyChore(choreId: string, memberId: string, done: boolean): Promise<ChoreResult> {
  const { supabase, tz } = await ctx();
  if (!isUuid(choreId) || !isUuid(memberId)) return { ok: false, error: "That chore isn't there anymore." };
  const { data, error } = await supabase.rpc("rpc_mark_chore", {
    p_chore: choreId,
    p_member: memberId,
    p_day: dayKeyInTz(new Date(), tz),
    p_done: done,
  });
  if (error) return { ok: false, error: "Couldn't update that chore." };
  touch();
  if (data === "already") return { ok: true, message: "Someone already did that one today" };
  if (data === "invalid") return { ok: false, error: "That chore isn't theirs to check off." };
  return { ok: true, message: done ? "Done!" : "Unchecked" };
}
