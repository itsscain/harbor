"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { tzFromSettings } from "@/lib/tz";

// Edit/delete/undo for the Plan tab (reminders, meals) and the shared lists — events are edited
// with the one EventEditor (calendar/event-actions.ts). Every action RETURNS an honest result for
// the toast; deletes are soft so Undo can bring things back.

export type PlanResult = { ok: true; message?: string; ids?: string[] } | { ok: false; error: string };

const clip = (v: unknown, max: number): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};
const dateKey = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};
const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"];
const LIST_KINDS = ["grocery", "todo"];

async function ctx() {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  const supabase = await createClient();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  return { household, supabase, tz };
}

function touch(...paths: string[]) {
  revalidatePath("/app");
  revalidatePath("/app/plan");
  for (const p of paths) revalidatePath(p);
}

async function validKid(supabase: Awaited<ReturnType<typeof createClient>>, householdId: string, id: string | null) {
  if (!id) return null;
  const { data } = await supabase.from("children").select("id").eq("id", id).eq("household_id", householdId).maybeSingle();
  return data?.id ?? null;
}

// ── Reminders ────────────────────────────────────────────────────────────────
export async function saveReminder(id: string, formData: FormData): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const title = clip(formData.get("title"), 120);
  if (!title) return { ok: false, error: "What should we remind you about?" };
  const due = dateKey(formData.get("due_date"));
  if (!due) return { ok: false, error: "Pick a day." };
  const { error } = await supabase
    .from("reminders")
    .update({ title, due_date: due, snoozed_until: null, child_id: await validKid(supabase, household.id, clip(formData.get("child_id"), 64)) })
    .eq("id", id)
    .eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save that reminder." };
  touch();
  return { ok: true, message: "Reminder saved" };
}

export async function deleteReminderSoft(id: string): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("reminders").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't delete that reminder." };
  touch();
  return { ok: true, message: "Reminder deleted" };
}

export async function restoreReminder(id: string): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("reminders").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Restored" };
}

// ── Meals ────────────────────────────────────────────────────────────────────
/** Add (no id) or update a meal. Dinner is the default — most families only plan dinners. */
export async function saveMeal(id: string | null, formData: FormData): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const title = clip(formData.get("title"), 80);
  if (!title) return { ok: false, error: "What's for dinner?" };
  const date = dateKey(formData.get("date"));
  if (!date) return { ok: false, error: "Pick a day." };
  const type = clip(formData.get("meal_type"), 12) ?? "dinner";
  const row = {
    title,
    date,
    emoji: clip(formData.get("emoji"), 8),
    meal_type: MEAL_TYPES.includes(type) ? type : "dinner",
    notes: clip(formData.get("notes"), 200),
  };
  const { error } = id
    ? await supabase.from("meals").update(row).eq("id", id).eq("household_id", household.id)
    : await supabase.from("meals").insert({ ...row, household_id: household.id });
  if (error) return { ok: false, error: "Couldn't save that meal." };
  touch();
  return { ok: true, message: id ? "Meal saved" : `${title} is on the menu` };
}

export async function deleteMealSoft(id: string): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("meals").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that meal." };
  touch();
  return { ok: true, message: "Meal removed" };
}

export async function restoreMeal(id: string): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("meals").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Restored" };
}

// ── Shared lists (the wall's Groceries + To-do) ──────────────────────────────
/** Add one or more items (commas / new lines) to a list — by its id, or (older callers) a kind. */
export async function addListItems(listOrKind: string, text: string): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  let list_id: string | null = null;
  let list_kind = LIST_KINDS.includes(listOrKind) ? listOrKind : "grocery";
  if (/^[0-9a-f-]{36}$/i.test(listOrKind)) {
    const { data: list } = await supabase.from("lists").select("id, kind").eq("id", listOrKind).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
    if (!list) return { ok: false, error: "That list isn't there anymore." };
    list_id = list.id;
    list_kind = list.kind === "custom" ? "custom" : list.kind;
  }
  const names = text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
  if (!names.length) return { ok: false, error: "Type something to add." };
  const { data, error } = await supabase
    .from("list_items")
    .insert(names.map((name) => ({ household_id: household.id, name: name.slice(0, 80), list_kind, list_id, added_by_label: "Phone" })))
    .select("id");
  if (error) return { ok: false, error: "Couldn't add that. Try again." };
  revalidatePath("/app/lists");
  return { ok: true, ids: (data ?? []).map((d) => d.id), message: names.length === 1 ? `Added ${names[0]}` : `Added ${names.length} items` };
}

export async function setListItemChecked(id: string, checked: boolean): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("list_items").update({ checked }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't update that." };
  revalidatePath("/app/lists");
  return { ok: true };
}

export async function renameListItem(id: string, name: string): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const n = clip(name, 80);
  if (!n) return { ok: false, error: "It needs a name." };
  const { error } = await supabase.from("list_items").update({ name: n }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't rename that." };
  revalidatePath("/app/lists");
  return { ok: true, message: "Saved" };
}

export async function deleteListItems(ids: string[]): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  if (!ids.length) return { ok: true };
  const { error } = await supabase
    .from("list_items")
    .update({ deleted_at: new Date().toISOString() })
    .in("id", ids.slice(0, 200))
    .eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that." };
  revalidatePath("/app/lists");
  return { ok: true, message: ids.length === 1 ? "Removed" : `Removed ${ids.length} items` };
}

export async function restoreListItems(ids: string[]): Promise<PlanResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("list_items").update({ deleted_at: null }).in("id", ids.slice(0, 200)).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring them back." };
  revalidatePath("/app/lists");
  return { ok: true, message: "Restored" };
}
