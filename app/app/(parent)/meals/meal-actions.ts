"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";

// Harbor 3 · P4b — the week's meals and the family's recipes, from the phone. A meal can point at
// a recipe and name who's cooking; a recipe's ingredients go onto Groceries in a tap (skipping
// what's already there). Every action RETURNS an honest result for the toast.

export type MealResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

const TYPES = ["breakfast", "lunch", "dinner", "snack"];
const clip = (v: unknown, max: number): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo ? Math.min(hi, n) : null;
};

async function ctx() {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  return { household, supabase: await createClient() };
}
function touch() {
  revalidatePath("/app/meals");
  revalidatePath("/app/plan");
  revalidatePath("/app");
}

/** Plan (no id) or change a meal: what, when, which recipe, who's cooking. */
export async function saveMealPlan(id: string | null, formData: FormData): Promise<MealResult> {
  const { household, supabase } = await ctx();
  const date = clip(formData.get("date"), 10);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Pick a day." };
  let type = String(formData.get("meal_type") ?? "dinner");
  if (!TYPES.includes(type)) type = "dinner";

  let recipe: { id: string; title: string; emoji: string | null } | null = null;
  const recipeId = formData.get("recipe_id");
  if (isUuid(recipeId)) {
    const { data } = await supabase.from("recipes").select("id, title, emoji").eq("id", recipeId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
    recipe = data ?? null;
  }
  const title = clip(formData.get("title"), 80) ?? recipe?.title ?? null;
  if (!title) return { ok: false, error: "What's on the menu?" };

  const wanted = [...new Set(formData.getAll("cooks").map(String).filter(isUuid))].slice(0, 10);
  let cooks: string[] = [];
  if (wanted.length) {
    const [{ data: kids }, { data: people }] = await Promise.all([
      supabase.from("children").select("id").eq("household_id", household.id).in("id", wanted),
      supabase.from("people").select("id").eq("household_id", household.id).in("id", wanted),
    ]);
    const ok = new Set([...(kids ?? []), ...(people ?? [])].map((r) => r.id));
    cooks = wanted.filter((x) => ok.has(x));
  }

  const row = {
    title,
    date,
    meal_type: type,
    emoji: clip(formData.get("emoji"), 8) ?? recipe?.emoji ?? null,
    notes: clip(formData.get("notes"), 200),
    recipe_id: recipe?.id ?? null,
    cook_ids: cooks,
  };
  const { error } = id
    ? await supabase.from("meals").update(row).eq("id", id).eq("household_id", household.id)
    : await supabase.from("meals").insert({ ...row, household_id: household.id });
  if (error) return { ok: false, error: "Couldn't save that meal." };
  touch();
  return { ok: true, message: id ? "Meal saved" : `${title} is on the menu` };
}

/** Save a recipe (no id = new). Ingredients: one per line. */
export async function saveRecipe(id: string | null, formData: FormData): Promise<MealResult> {
  const { household, supabase } = await ctx();
  const title = clip(formData.get("title"), 80);
  if (!title) return { ok: false, error: "Give the recipe a name." };
  const ingredients = String(formData.get("ingredients") ?? "")
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 60)
    .map((l) => l.slice(0, 120));
  let source = clip(formData.get("source_url"), 500);
  if (source && !/^https?:\/\//i.test(source)) source = `https://${source}`;
  try {
    if (source) new URL(source);
  } catch {
    return { ok: false, error: "That link doesn't look right." };
  }
  const row = {
    title,
    emoji: clip(formData.get("emoji"), 8),
    ingredients,
    steps: clip(formData.get("steps"), 6000),
    notes: clip(formData.get("notes"), 1000),
    source_url: source,
    servings: int(formData.get("servings"), 1, 50),
    minutes: int(formData.get("minutes"), 1, 1440),
  };
  if (!id) {
    const { data, error } = await supabase.from("recipes").insert({ ...row, household_id: household.id }).select("id").single();
    if (error || !data) return { ok: false, error: "Couldn't save that recipe." };
    touch();
    return { ok: true, id: data.id, message: `${title} saved` };
  }
  const { error } = await supabase.from("recipes").update(row).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save that recipe." };
  touch();
  return { ok: true, message: "Recipe saved" };
}

export async function deleteRecipe(id: string): Promise<MealResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("recipes").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that recipe." };
  touch();
  return { ok: true, message: "Recipe removed" };
}

export async function restoreRecipe(id: string): Promise<MealResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("recipes").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Back" };
}

/** A recipe's ingredients onto the family's Groceries list (what's already there is skipped). */
export async function addRecipeToGroceries(recipeId: string): Promise<MealResult> {
  const { household, supabase } = await ctx();
  if (!isUuid(recipeId)) return { ok: false, error: "That recipe isn't there anymore." };
  const [{ data: recipe }, { data: list }] = await Promise.all([
    supabase.from("recipes").select("title, ingredients").eq("id", recipeId).eq("household_id", household.id).is("deleted_at", null).maybeSingle(),
    supabase.from("lists").select("id, name").eq("household_id", household.id).eq("kind", "grocery").is("deleted_at", null).order("sort_order").limit(1).maybeSingle(),
  ]);
  if (!recipe) return { ok: false, error: "That recipe isn't there anymore." };
  const lines = (Array.isArray(recipe.ingredients) ? recipe.ingredients : []).filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  if (!lines.length) return { ok: false, error: "That recipe has no ingredients yet." };
  const { data: open } = await supabase
    .from("list_items")
    .select("name")
    .eq("household_id", household.id)
    .eq("checked", false)
    .is("deleted_at", null)
    .eq(list ? "list_id" : "list_kind", list ? list.id : "grocery");
  const have = new Set((open ?? []).map((r) => r.name.trim().toLowerCase()));
  const fresh = lines.filter((l) => !have.has(l.trim().toLowerCase()));
  if (!fresh.length) return { ok: true, message: `Everything's already on ${list?.name ?? "Groceries"}` };
  const { error } = await supabase.from("list_items").insert(
    fresh.map((name) => ({ household_id: household.id, name: name.slice(0, 80), list_id: list?.id ?? null, list_kind: "grocery", added_by_label: recipe.title.slice(0, 40) })),
  );
  if (error) return { ok: false, error: "Couldn't add those. Try again." };
  revalidatePath("/app/lists");
  return { ok: true, message: `Added ${fresh.length} to ${list?.name ?? "Groceries"}` };
}
