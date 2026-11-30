"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";

// Harbor 3 · P4a — the family's lists (any number): make one, rename it, give it an icon, choose
// whether it shows on the wall, remove it (with Undo). Items are added with plan-actions'
// addListItems (it takes a list id). Every action RETURNS an honest result.

export type ListResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

const MAX_LISTS = 20;
const clip = (v: unknown, max: number): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};

async function ctx() {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  return { household, supabase: await createClient() };
}

function touch() {
  revalidatePath("/app/lists");
  revalidatePath("/app");
}

export async function createList(formData: FormData): Promise<ListResult> {
  const { household, supabase } = await ctx();
  const name = clip(formData.get("name"), 40);
  if (!name) return { ok: false, error: "Give the list a name." };
  const { data: existing } = await supabase.from("lists").select("sort_order").eq("household_id", household.id).is("deleted_at", null);
  if ((existing ?? []).length >= MAX_LISTS) return { ok: false, error: `A family can have up to ${MAX_LISTS} lists.` };
  const next = Math.max(-1, ...(existing ?? []).map((l) => l.sort_order)) + 1;
  const { data, error } = await supabase
    .from("lists")
    .insert({
      household_id: household.id,
      name,
      kind: "custom",
      icon: clip(formData.get("icon"), 8) ?? "📝",
      show_on_wall: formData.get("show_on_wall") === "on",
      sort_order: next,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't make that list. Try again." };
  touch();
  return { ok: true, id: data.id, message: `${name} is ready` };
}

export async function updateList(id: string, formData: FormData): Promise<ListResult> {
  const { household, supabase } = await ctx();
  const name = clip(formData.get("name"), 40);
  if (!name) return { ok: false, error: "Give the list a name." };
  const { error } = await supabase
    .from("lists")
    .update({ name, icon: clip(formData.get("icon"), 8), show_on_wall: formData.get("show_on_wall") === "on" })
    .eq("id", id)
    .eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save that list." };
  touch();
  return { ok: true, message: "Saved" };
}

export async function deleteList(id: string): Promise<ListResult> {
  const { household, supabase } = await ctx();
  const { data: list } = await supabase.from("lists").select("kind").eq("id", id).eq("household_id", household.id).maybeSingle();
  if (!list) return { ok: false, error: "That list isn't there anymore." };
  if (list.kind !== "custom") return { ok: false, error: "Groceries and To-do stay — you can hide them from the wall instead." };
  const { error } = await supabase.from("lists").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that list." };
  touch();
  return { ok: true, message: "List removed" };
}

export async function restoreList(id: string): Promise<ListResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("lists").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Back" };
}
