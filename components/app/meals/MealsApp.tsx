"use client";

import { Fragment, useOptimistic, useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, Clock, Plus, ShoppingCart } from "lucide-react";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup, ChildChips, MiniAvatar } from "@/components/ui/Chips";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { Button, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { saveMealPlan, saveRecipe, deleteRecipe, restoreRecipe, addRecipeToGroceries } from "@/app/app/(parent)/meals/meal-actions";
import { deleteMealSoft, restoreMeal } from "@/app/app/(parent)/plan/plan-actions";
import type { Member } from "@/lib/members";
import { dayNumOfKey, weekdayOf } from "@/lib/calendar/rrule";
import { cn } from "@/lib/cn";
import { Pic } from "@/components/ui/Pic";

export type MealRow = {
  id: string;
  date: string;
  meal_type: string;
  title: string;
  emoji: string | null;
  notes: string | null;
  sort_order: number;
  recipe_id: string | null;
  cook_ids: string[] | null;
};
export type RecipeRow = {
  id: string;
  title: string;
  emoji: string | null;
  ingredients: string[];
  steps: string | null;
  notes: string | null;
  source_url: string | null;
  servings: number | null;
  minutes: number | null;
};

const TYPES = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];
const ORDER: Record<string, number> = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 };
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (k: string) => `${WEEKDAY[weekdayOf(dayNumOfKey(k))]}, ${MONTH[Number(k.slice(5, 7)) - 1]} ${Number(k.slice(8))}`;

type Editing = { kind: "meal"; meal: MealRow | null; date: string; type: string } | { kind: "recipe"; recipe: RecipeRow | null } | null;

/** Meals on the phone (Harbor 3 · P4b): this week and next, day by day, plus the recipe box. */
export function MealsApp({ today, days, meals, recipes, members }: { today: string; days: string[]; meals: MealRow[]; recipes: RecipeRow[]; members: Member[] }) {
  const [week, setWeek] = useState<"this" | "next">("this");
  const [editing, setEditing] = useState<Editing>(null);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const byId = new Map(members.map((m) => [m.id, m]));
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const shown = week === "this" ? days.slice(0, 7) : days.slice(7, 14);
  // This week opens on today: the days already behind fold away under it (planning looks ahead).
  const [showEarlier, setShowEarlier] = useState(false);
  const earlier = week === "this" ? shown.filter((d) => d < today) : [];
  const ahead = week === "this" ? shown.filter((d) => d >= today) : shown;
  const live = meals.filter((m) => !gone.includes(m.id));
  const chips = members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }));

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <ChipGroup
          value={week}
          onChange={(v) => setWeek((v[0] as "this" | "next") ?? "this")}
          options={[
            { value: "this", label: "This week" },
            { value: "next", label: "Next week" },
          ]}
        />
      </div>

      <div className="mb-8 space-y-3">
        {[...ahead, ...(showEarlier ? earlier : [])].map((d, at) => {
          const dayMeals = live.filter((m) => m.date === d).sort((a, b) => (ORDER[a.meal_type] ?? 9) - (ORDER[b.meal_type] ?? 9) || a.sort_order - b.sort_order);
          const past = d < today;
          const fold =
            at === ahead.length && earlier.length > 0 ? (
              <p key="earlier-head" className="row-settle px-1 pt-3 text-eyebrow text-fg-muted">
                Earlier this week
              </p>
            ) : null;
          return (
            <Fragment key={d}>
            {fold}
            <section className={cn("overflow-hidden rounded-2xl border bg-surface", d === today ? "border-accent/60" : "border-line", past && "row-settle opacity-70")}>
              <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
                <h2 className="text-[15px] font-semibold text-fg">
                  {dayLabel(d)}
                  {d === today && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold text-accent">Today</span>}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditing({ kind: "meal", meal: null, date: d, type: dayMeals.some((m) => m.meal_type === "dinner") ? "lunch" : "dinner" })}
                  className="tap -mr-1.5 inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-accent"
                  aria-label={`Add a meal on ${dayLabel(d)}`}
                >
                  <Plus className="h-4 w-4" /> Meal
                </button>
              </div>
              {dayMeals.length > 0 && (
                <ul className="divide-y divide-line border-t border-line">
                  {dayMeals.map((m) => {
                    const cooks = (m.cook_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Member[];
                    const r = m.recipe_id ? recipeById.get(m.recipe_id) : undefined;
                    return (
                      <li key={m.id}>
                        <button
                          type="button"
                          onClick={() => setEditing({ kind: "meal", meal: m, date: m.date, type: m.meal_type })}
                          className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2"
                        >
                          <Pic e={m.emoji ?? r?.emoji ?? "🍽️"} className="h-8 w-8" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-fg">{m.title}</span>
                            <span className="flex items-center gap-1.5 truncate text-xs capitalize text-fg-muted">
                              {m.meal_type}
                              {r && (
                                <>
                                  {" · "}
                                  <BookOpen className="h-3 w-3" /> recipe
                                </>
                              )}
                            </span>
                          </span>
                          {cooks.length > 0 && (
                            <span className="flex -space-x-1.5">
                              {cooks.slice(0, 3).map((c) => (
                                <MiniAvatar key={c.id} kid={{ id: c.id, name: c.name, avatar: c.avatar, photo_url: c.photoUrl, color: c.color }} size={24} />
                              ))}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            </Fragment>
          );
        })}
        {earlier.length > 0 && !showEarlier && (
          <button type="button" onClick={() => setShowEarlier(true)} className="tap flex min-h-12 w-full items-center gap-2 rounded-2xl border border-dashed border-line px-4 text-left text-[15px] font-semibold text-fg-muted">
            <ChevronDown className="h-4 w-4" />
            <span className="flex-1">Earlier this week</span>
            <span className="font-normal">
              {(() => {
                const n = live.filter((m) => earlier.includes(m.date)).length;
                return n === 0 ? "Nothing was planned" : `${n} ${n === 1 ? "meal" : "meals"}`;
              })()}
            </span>
          </button>
        )}
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-eyebrow text-fg-muted">Recipes</h2>
          <Button size="sm" variant="secondary" onClick={() => setEditing({ kind: "recipe", recipe: null })}>
            <Plus className="h-4 w-4" /> Recipe
          </Button>
        </div>
        {recipes.filter((r) => !gone.includes(r.id)).length === 0 ? (
          <button
            type="button"
            onClick={() => setEditing({ kind: "recipe", recipe: null })}
            className="tap w-full rounded-2xl border border-dashed border-line bg-surface p-5 text-left text-sm text-fg-muted"
          >
            Save the family&apos;s go-to recipes — then their ingredients go to Groceries in a tap, and the wall shows how to make them.
          </button>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {recipes
              .filter((r) => !gone.includes(r.id))
              .map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setEditing({ kind: "recipe", recipe: r })} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2">
                    <Pic e={r.emoji ?? "📖"} className="h-8 w-8" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-fg">{r.title}</span>
                      <span className="flex items-center gap-2 text-xs text-fg-muted">
                        {r.ingredients.length} ingredients
                        {r.minutes ? (
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" /> {r.minutes} min
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
                  </button>
                </li>
              ))}
          </ul>
        )}
      </section>

      <Sheet
        open={editing?.kind === "meal"}
        onClose={() => setEditing(null)}
        title={editing?.kind === "meal" ? (editing.meal ? "Edit meal" : `Plan a meal · ${dayLabel(editing.date)}`) : ""}
      >
        {editing?.kind === "meal" && (
          <MealForm key={editing.meal?.id ?? `new:${editing.date}`} meal={editing.meal} date={editing.date} type={editing.type} recipes={recipes} chips={chips} onDeleted={hide} />
        )}
      </Sheet>
      <Sheet open={editing?.kind === "recipe"} onClose={() => setEditing(null)} title={editing?.kind === "recipe" ? (editing.recipe ? editing.recipe.title : "New recipe") : ""}>
        {editing?.kind === "recipe" && <RecipeForm key={editing.recipe?.id ?? "new"} recipe={editing.recipe} onDeleted={hide} />}
      </Sheet>
    </>
  );
}

function MealForm({
  meal,
  date,
  type,
  recipes,
  chips,
  onDeleted,
}: {
  meal: MealRow | null;
  date: string;
  type: string;
  recipes: RecipeRow[];
  chips: { id: string; name: string; avatar: string | null; photo_url: string | null; color: string | null }[];
  onDeleted: (id: string) => void;
}) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [mealType, setMealType] = useState(meal?.meal_type ?? type);
  const [recipeId, setRecipeId] = useState(meal?.recipe_id ?? "");
  const [title, setTitle] = useState(meal?.title ?? "");
  const [cooks, setCooks] = useState<string[]>(meal?.cook_ids ?? []);
  const recipe = recipes.find((r) => r.id === recipeId);

  return (
    <ActionForm action={saveMealPlan.bind(null, meal?.id ?? null)} success={(r) => (r as { message?: string } | null)?.message ?? "Saved"} closeOnSuccess className="space-y-5">
      <input type="hidden" name="date" value={meal?.date ?? date} />
      <Field label="Which meal?">
        <ChipGroup name="meal_type" value={mealType} onChange={(v) => setMealType(v[0] ?? "dinner")} options={TYPES} />
      </Field>
      {recipes.length > 0 && (
        <Field label="From a recipe" htmlFor="mp-recipe" hint={recipe ? `${recipe.ingredients.length} ingredients — the wall shows how to make it.` : undefined}>
          <Select
            id="mp-recipe"
            name="recipe_id"
            value={recipeId}
            onChange={(e) => {
              setRecipeId(e.target.value);
              const r = recipes.find((x) => x.id === e.target.value);
              if (r && !title.trim()) setTitle(r.title);
            }}
          >
            <option value="">No recipe</option>
            {recipes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="flex items-end gap-3">
        <EmojiPicker name="emoji" defaultValue={meal?.emoji ?? recipe?.emoji ?? "🍽️"} label="Picture" />
        <Field label="What's on the menu?" htmlFor="mp-title" className="flex-1">
          <Input id="mp-title" name="title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={recipe?.title ?? "Taco night"} data-autofocus={!meal || undefined} />
        </Field>
      </div>
      {chips.length > 0 && (
        <Field label="Who's cooking?" hint="Optional — their faces show on the wall.">
          <ChildChips name="cooks" kids={chips} multiple value={cooks} onChange={setCooks} />
        </Field>
      )}
      <Field label="Notes" htmlFor="mp-notes">
        <Input id="mp-notes" name="notes" maxLength={200} defaultValue={meal?.notes ?? ""} placeholder="Double batch for lunches" />
      </Field>
      {recipe && (
        <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => addRecipeToGroceries(recipe.id))}>
          <ShoppingCart className="h-4 w-4" /> Add ingredients to Groceries
        </Button>
      )}
      <FormError />
      <SheetActions className={meal ? "sm:justify-between" : undefined}>
        {meal && (
          <Button
            type="button"
            variant="ghost"
            className="text-error"
            disabled={pending}
            onClick={() => run(() => deleteMealSoft(meal.id), { optimistic: () => onDeleted(meal.id), undo: () => restoreMeal(meal.id), onDone: () => close?.() })}
          >
            Remove
          </Button>
        )}
        <SubmitButton size="lg" className={meal ? undefined : "w-full sm:w-auto"} confirmSaved={false}>
          {meal ? "Save" : "Add to the menu"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}

function RecipeForm({ recipe, onDeleted }: { recipe: RecipeRow | null; onDeleted: (id: string) => void }) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  return (
    <ActionForm action={saveRecipe.bind(null, recipe?.id ?? null)} success={(r) => (r as { message?: string } | null)?.message ?? "Saved"} closeOnSuccess className="space-y-5">
      <div className="flex items-end gap-3">
        <EmojiPicker name="emoji" defaultValue={recipe?.emoji ?? "📖"} label="Picture" />
        <Field label="Recipe" htmlFor="rc-title" className="flex-1">
          <Input id="rc-title" name="title" required maxLength={80} defaultValue={recipe?.title ?? ""} placeholder="Chicken tacos" data-autofocus={!recipe || undefined} />
        </Field>
      </div>
      <Field label="Ingredients" htmlFor="rc-ing" hint="One per line — each can go onto Groceries in a tap.">
        <Textarea id="rc-ing" name="ingredients" rows={6} defaultValue={recipe?.ingredients.join("\n") ?? ""} placeholder={"1 lb chicken thighs\nTortillas\nCheddar\n2 limes"} />
      </Field>
      <Field label="How to make it" htmlFor="rc-steps" hint="A step per line — the wall numbers them.">
        <Textarea id="rc-steps" name="steps" rows={5} defaultValue={recipe?.steps ?? ""} placeholder={"Season and sear the chicken\nSlice and warm the tortillas\nLoad them up"} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Minutes" htmlFor="rc-min">
          <Input id="rc-min" name="minutes" type="number" inputMode="numeric" min={1} max={1440} defaultValue={recipe?.minutes ?? ""} />
        </Field>
        <Field label="Serves" htmlFor="rc-srv">
          <Input id="rc-srv" name="servings" type="number" inputMode="numeric" min={1} max={50} defaultValue={recipe?.servings ?? ""} />
        </Field>
      </div>
      <Field label="Link" htmlFor="rc-url" hint="Where it's from (optional).">
        <Input id="rc-url" name="source_url" inputMode="url" maxLength={500} defaultValue={recipe?.source_url ?? ""} placeholder="https://…" />
      </Field>
      <Field label="Notes" htmlFor="rc-notes">
        <Input id="rc-notes" name="notes" maxLength={1000} defaultValue={recipe?.notes ?? ""} placeholder="The kids love squeezing the limes" />
      </Field>
      {recipe && recipe.ingredients.length > 0 && (
        <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => addRecipeToGroceries(recipe.id))}>
          <ShoppingCart className="h-4 w-4" /> Add ingredients to Groceries
        </Button>
      )}
      <FormError />
      <SheetActions className={recipe ? "sm:justify-between" : undefined}>
        {recipe && (
          <Button
            type="button"
            variant="ghost"
            className="text-error"
            disabled={pending}
            onClick={() => run(() => deleteRecipe(recipe.id), { optimistic: () => onDeleted(recipe.id), undo: () => restoreRecipe(recipe.id), onDone: () => close?.() })}
          >
            Delete recipe
          </Button>
        )}
        <SubmitButton size="lg" className={recipe ? undefined : "w-full sm:w-auto"} confirmSaved={false}>
          {recipe ? "Save" : "Save recipe"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}
