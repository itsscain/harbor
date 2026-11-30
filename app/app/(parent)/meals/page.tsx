import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { MealsApp, type MealRow, type RecipeRow } from "@/components/app/meals/MealsApp";
import { toMembers } from "@/lib/members";
import { dayKeyInTz, tzFromSettings } from "@/lib/tz";
import { dayNumOfKey, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";

export const metadata = { title: "Meals" };
export const dynamic = "force-dynamic";

/** Today in the family zone (a helper, so the page render stays pure). */
function todayIn(tz: string): string {
  return dayKeyInTz(new Date(), tz);
}

// Meals (Harbor 3) — plan this week and next (breakfast to dinner), keep the family's recipes, and
// send a recipe's ingredients to Groceries. The wall shows the week; tap a meal there for its recipe.
export default async function MealsPage() {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Meals" subtitle="No household yet." />;
  const supabase = await createClient();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  const today = todayIn(tz);
  const n = dayNumOfKey(today);
  const monday = n - ((weekdayOf(n) + 6) % 7);
  const days = Array.from({ length: 14 }, (_, i) => keyOfDay(monday + i));
  const [{ data: meals }, { data: recipes }, { data: kids }, { data: people }] = await Promise.all([
    supabase
      .from("meals")
      .select("id, date, meal_type, title, emoji, notes, sort_order, recipe_id, cook_ids")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .gte("date", days[0])
      .lte("date", days[13])
      .order("date")
      .order("sort_order"),
    supabase
      .from("recipes")
      .select("id, title, emoji, ingredients, steps, notes, source_url, servings, minutes")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .order("title"),
    supabase.from("children").select("id, name, avatar, photo_url, color, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("people").select("id, name, avatar, photo_url, color, role, sort_order").eq("household_id", household.id).is("deleted_at", null),
  ]);

  return (
    <>
      <PageHeader title="Meals" subtitle="Plan the week, keep your recipes, and send ingredients to Groceries." />
      <MealsApp
        today={today}
        days={days}
        meals={(meals ?? []) as MealRow[]}
        recipes={((recipes ?? []) as unknown as RecipeRow[]).map((r) => ({
          ...r,
          ingredients: (Array.isArray(r.ingredients) ? r.ingredients : []).filter((x): x is string => typeof x === "string"),
        }))}
        members={toMembers({ children: kids ?? [], people: people ?? [] })}
      />
    </>
  );
}
