"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Plus, ShoppingCart, Users, UtensilsCrossed, Check } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskMeal, KioskRecipe } from "@/lib/kiosk/types";
import type { Member } from "@/lib/members";
import { serviceDay } from "@/lib/kiosk/time";
import { dayNumOfKey, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";
import { haptic, HAPTIC } from "@/lib/kiosk/feedback";
import { MemberStack } from "./Member";
import { Pressable } from "./Pressable";
import { KButton, KEmpty, KSheet } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

const TYPES = [
  { key: "breakfast", label: "Breakfast" },
  { key: "lunch", label: "Lunch" },
  { key: "dinner", label: "Dinner" },
  { key: "snack", label: "Snacks" },
] as const;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function weekFrom(day: string, offset: number): string[] {
  const n = dayNumOfKey(day) + offset * 7;
  const monday = n - ((weekdayOf(n) + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => keyOfDay(monday + i));
}
const short = (key: string) => `${MONTH[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8))}`;

/** MEALS (Harbor 3 · P4b) — the family's week of meals: a column per day, a row per meal, tonight
 *  lit. Tap a meal for its recipe; its ingredients go onto Groceries in a tap. Planned on the phone. */
export function MealsView({ kiosk, byId }: { kiosk: Kiosk; byId: Map<string, Member> }) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<KioskMeal | null>(null);
  const state = kiosk.state;
  const today = state ? serviceDay(state) : "";
  const days = useMemo(() => (today ? weekFrom(today, offset) : []), [today, offset]);
  if (!state) return null;
  const meals = (state.snapshot.meals ?? []).filter((m) => days.includes(m.date));
  const recipes = new Map((state.snapshot.recipes ?? []).map((r) => [r.id, r]));
  const rows = TYPES.filter((t) => t.key === "dinner" || meals.some((m) => m.meal_type === t.key));
  const tonight = (state.snapshot.meals ?? []).filter((m) => m.date === today && m.meal_type === "dinner");

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex shrink-0 items-center gap-4 rounded-2xl bg-kpanel px-5 py-3.5 shadow-k ring-1 ring-kline/60">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] font-bold tracking-tight text-ktext">Meals</h1>
          <p className="truncate text-[15px] text-kmute">
            {tonight.length ? (
              <>
                Tonight: <span className="font-semibold text-ktext">{tonight.map((m) => m.title).join(" · ")}</span>
              </>
            ) : (
              "Nothing planned for dinner tonight — plan the week in the Harbor app."
            )}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <span className="text-[15px] font-semibold text-kmute">
            {offset === 0 ? "This week" : offset === 1 ? "Next week" : offset === -1 ? "Last week" : `${short(days[0])} – ${short(days[6])}`}
          </span>
          <KButton variant="tonal" size="sm" onClick={() => setOffset((o) => Math.max(-4, o - 1))} aria-label="Previous week">
            <ChevronLeft className="h-5 w-5" />
          </KButton>
          <KButton variant="tonal" size="sm" onClick={() => setOffset((o) => Math.min(8, o + 1))} aria-label="Next week">
            <ChevronRight className="h-5 w-5" />
          </KButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60">
        <div className="sticky top-0 z-10 grid grid-cols-[7rem_repeat(7,minmax(0,1fr))] gap-1.5 bg-kpanel px-3 pb-2 pt-3">
          <span />
          {days.map((d) => (
            <span
              key={d}
              className={cn("rounded-lg py-1.5 text-center text-sm font-semibold", d === today ? "bg-kwater text-konwater" : "text-kmute")}
            >
              {WEEKDAY[weekdayOf(dayNumOfKey(d))]} <span className="tabular-nums">{Number(d.slice(8))}</span>
            </span>
          ))}
        </div>
        {meals.length === 0 && offset !== 0 ? (
          <KEmpty icon={UtensilsCrossed} title="Nothing planned this week" hint="Plan meals in the Harbor app — More → Meals." className="py-14" />
        ) : (
          rows.map((t) => (
            <div key={t.key} className="grid grid-cols-[7rem_repeat(7,minmax(0,1fr))] gap-1.5 px-3 py-1.5">
              <span className="pt-3 text-[13px] font-bold uppercase tracking-[0.12em] text-kmute">{t.label}</span>
              {days.map((d) => {
                const here = meals.filter((m) => m.date === d && m.meal_type === t.key).sort((a, b) => a.sort_order - b.sort_order);
                return (
                  <div key={d} className={cn("flex min-h-[5.5rem] flex-col gap-1.5 rounded-xl p-1.5", d === today ? "bg-kwater/10 ring-1 ring-kwater/30" : "bg-kraise/40")}>
                    {here.map((m) => {
                      const cooks = (m.cook_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Member[];
                      const recipe = m.recipe_id ? recipes.get(m.recipe_id) : undefined;
                      return (
                        <Pressable
                          key={m.id}
                          haptics
                          onClick={() => setOpen(m)}
                          className="kiosk-tap flex flex-1 flex-col items-start gap-1 rounded-lg bg-kpanel px-2.5 py-2 text-left shadow-k ring-1 ring-kline/50"
                        >
                          <span className="text-2xl leading-none" aria-hidden>
                            {m.emoji ?? recipe?.emoji ?? "🍽️"}
                          </span>
                          <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-ktext">{m.title}</span>
                          {cooks.length > 0 && <MemberStack members={cooks} size={20} max={3} />}
                        </Pressable>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {open && <MealSheet meal={open} recipe={open.recipe_id ? recipes.get(open.recipe_id) : undefined} byId={byId} kiosk={kiosk} onClose={() => setOpen(null)} />}
    </div>
  );
}

function MealSheet({
  meal,
  recipe,
  byId,
  kiosk,
  onClose,
}: {
  meal: KioskMeal;
  recipe: KioskRecipe | undefined;
  byId: Map<string, Member>;
  kiosk: Kiosk;
  onClose: () => void;
}) {
  const [added, setAdded] = useState<Set<string>>(new Set());
  const lists = kiosk.state?.snapshot.lists ?? [];
  const grocery = lists.find((l) => l.kind === "grocery" && !l.deleted_at);
  const cooks = (meal.cook_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Member[];
  const ingredients = (recipe?.ingredients ?? []).filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  const onList = new Set(
    (kiosk.state?.snapshot.list_items ?? [])
      .filter((i) => !i.checked && (grocery ? i.list_id === grocery.id || (!i.list_id && i.list_kind === "grocery") : i.list_kind === "grocery"))
      .map((i) => i.name.trim().toLowerCase()),
  );
  const addOne = (line: string) => {
    if (added.has(line) || onList.has(line.trim().toLowerCase())) return;
    kiosk.addListItem(line, grocery ? { list_id: grocery.id } : { list_kind: "grocery" });
    haptic(HAPTIC.tapLight);
    setAdded((s) => new Set(s).add(line));
  };
  const missing = ingredients.filter((l) => !added.has(l) && !onList.has(l.trim().toLowerCase()));

  return (
    <KSheet
      title={
        <span className="flex items-center gap-2.5 font-display text-[22px] font-bold text-ktext">
          <span aria-hidden>{meal.emoji ?? recipe?.emoji ?? "🍽️"}</span> {meal.title}
        </span>
      }
      onClose={onClose}
      size="lg"
      footer={
        ingredients.length > 0 ? (
          <KButton variant="primary" size="lg" disabled={!missing.length} onClick={() => missing.forEach(addOne)}>
            <ShoppingCart className="h-5 w-5" /> {missing.length ? `Add ${missing.length} to ${grocery?.name ?? "Groceries"}` : "All on the list"}
          </KButton>
        ) : undefined
      }
    >
      <div className="space-y-4 px-5 pb-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px] text-kmute">
          <span className="capitalize">{meal.meal_type}</span>
          {cooks.length > 0 && (
            <span className="inline-flex items-center gap-2">
              <Users className="h-4 w-4" /> {cooks.map((c) => c.name).join(" & ")} cooking
            </span>
          )}
          {recipe?.minutes ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" /> {recipe.minutes} min
            </span>
          ) : null}
          {recipe?.servings ? <span>Serves {recipe.servings}</span> : null}
        </div>
        {meal.notes && <p className="text-[16px] text-ktext">{meal.notes}</p>}
        {ingredients.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-kmute">Ingredients</h3>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {ingredients.map((line) => {
                const have = added.has(line) || onList.has(line.trim().toLowerCase());
                return (
                  <li key={line} className="flex items-center gap-2 rounded-xl bg-kraise/60 px-3 py-2">
                    <span className="min-w-0 flex-1 text-[16px] text-ktext">{line}</span>
                    <button
                      type="button"
                      onClick={() => addOne(line)}
                      disabled={have}
                      aria-label={have ? `${line} is on the list` : `Add ${line} to groceries`}
                      className={cn("kiosk-tap grid h-9 w-9 shrink-0 place-items-center rounded-lg", have ? "text-kgood" : "bg-kpanel text-kwater ring-1 ring-kline/60")}
                    >
                      {have ? <Check className="h-5 w-5" strokeWidth={3} /> : <Plus className="h-5 w-5" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {recipe?.steps && (
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-kmute">How to make it</h3>
            <ol className="space-y-2">
              {recipe.steps
                .split(/\n+/)
                .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
                .filter(Boolean)
                .map((s, i) => (
                  <li key={i} className="flex gap-3 text-[16px] leading-relaxed text-ktext">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-kraise text-sm font-bold text-kmute">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
            </ol>
          </section>
        )}
        {recipe?.notes && <p className="text-[15px] text-kmute">{recipe.notes}</p>}
        {!recipe && !meal.notes && <p className="text-[15px] text-kmute">Add a recipe to this meal in the Harbor app to see its ingredients here.</p>}
      </div>
    </KSheet>
  );
}
