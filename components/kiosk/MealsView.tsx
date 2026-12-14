"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, Clock, Plus, ShoppingCart, Users, UtensilsCrossed } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskMeal, KioskRecipe } from "@/lib/kiosk/types";
import { firstName, type Member } from "@/lib/members";
import { serviceDay } from "@/lib/kiosk/time";
import { dayNumOfKey, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";
import { feedback } from "@/lib/kiosk/feedback";
import { MemberStack } from "./Member";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { CheckDot } from "./fx/CheckDot";
import { KButton, KCard, KEmpty, KIconButton, KPageHead, KSheet } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/** Eaten in this order. */
const TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
const TYPE_NAME: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Seven days from today (offset 0), or the seven before / after them. The wall looks AHEAD:
 *  on a Sunday the calendar week is six days of what's already been eaten. */
function daysFrom(day: string, offset: number): string[] {
  const n = dayNumOfKey(day) + offset * 7;
  return Array.from({ length: 7 }, (_, i) => keyOfDay(n + i));
}
const short = (key: string) => `${MONTH[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8))}`;
/** The meal a day is known for: dinner, else the first thing planned. */
const starOf = (list: KioskMeal[]) => list.find((m) => m.meal_type === "dinner") ?? list[0] ?? null;

/** MEALS — the menu board. Tonight is the big thing; the days ahead are a list you can read from
 *  the table. Tap a meal for its recipe; its ingredients go onto Groceries in a tap. Planned on
 *  the phone. */
export function MealsView({ kiosk, byId }: { kiosk: Kiosk; byId: Map<string, Member> }) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<KioskMeal | null>(null);
  const state = kiosk.state;
  const today = state ? serviceDay(state) : "";
  const days = useMemo(() => (today ? daysFrom(today, offset) : []), [today, offset]);
  if (!state) return null;
  const all = state.snapshot.meals ?? [];
  const recipes = new Map((state.snapshot.recipes ?? []).map((r) => [r.id, r]));
  const mealsOn = (d: string) => TYPES.flatMap((t) => all.filter((m) => m.date === d && m.meal_type === t).sort((x, y) => x.sort_order - y.sort_order));
  const planned = days.some((d) => all.some((m) => m.date === d));
  const tonight = all.filter((m) => m.date === today && m.meal_type === "dinner");
  const when = offset === 0 ? "Next 7 days" : `${short(days[0])} – ${short(days[6])}`;
  const rows = offset === 0 ? days.slice(1) : days;

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-hidden px-5 pb-5 pt-1">
      <KPageHead
        title="Meals"
        sub={tonight.length ? `Tonight: ${tonight.map((m) => m.title).join(" and ")}` : "Nothing planned for tonight yet"}
        right={
          <div className="flex items-center gap-2">
            <KIconButton variant="panel" onClick={() => setOffset((o) => Math.max(-4, o - 1))} aria-label="The seven days before">
              <ChevronLeft className="h-5 w-5" />
            </KIconButton>
            <span key={offset} className="tide-fade min-w-[132px] text-center text-[17px] font-semibold tabular-nums text-ktext">
              {when}
            </span>
            <KIconButton variant="panel" onClick={() => setOffset((o) => Math.min(8, o + 1))} aria-label="The seven days after">
              <ChevronRight className="h-5 w-5" />
            </KIconButton>
          </div>
        }
      />

      {!planned ? (
        <div key={offset} className="tide-fade grid min-h-0 flex-1 place-items-center">
          <KEmpty icon={UtensilsCrossed} title={offset === 0 ? "Nothing planned for the week ahead" : "Nothing planned for those days"} hint="Plan meals in the Harbor app and they show up here." />
        </div>
      ) : (
        <div key={offset} className={cn("grid min-h-0 flex-1 gap-4 portrait:grid-cols-1 portrait:grid-rows-[auto_minmax(0,1fr)]", offset === 0 ? "grid-cols-[minmax(0,44fr)_minmax(0,56fr)]" : "grid-cols-1")}>
          {offset === 0 && <Tonight meals={mealsOn(today)} recipes={recipes} byId={byId} onOpen={setOpen} />}
          <KCard className="tide-in flex min-h-0 flex-col rounded-[24px]" style={{ "--i": 1 } as CSSProperties}>
            <ol className={cn("soft-scroll min-h-0 flex-1 overflow-y-auto px-2 py-1", offset === 0 ? "flex flex-col" : "grid grid-flow-col grid-cols-2 grid-rows-4 gap-x-3 portrait:flex portrait:flex-col")}>
              {rows.map((d, i) => (
                <DayRow key={d} i={i} day={d} today={today} meals={mealsOn(d)} recipes={recipes} byId={byId} onOpen={setOpen} />
              ))}
            </ol>
          </KCard>
        </div>
      )}

      {open && <MealSheet meal={open} recipe={open.recipe_id ? recipes.get(open.recipe_id) : undefined} byId={byId} kiosk={kiosk} onClose={() => setOpen(null)} />}
    </div>
  );
}

const picOf = (m: KioskMeal, recipes: Map<string, KioskRecipe>) => m.emoji ?? (m.recipe_id ? recipes.get(m.recipe_id)?.emoji : null) ?? "🍽️";
const cooksOf = (m: KioskMeal, byId: Map<string, Member>) => (m.cook_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Member[];
const names = (list: Member[]) => (list.length <= 2 ? list.map((c) => firstName(c.name)).join(" and ") : `${list.slice(0, -1).map((c) => firstName(c.name)).join(", ")} and ${firstName(list[list.length - 1].name)}`);

/** Today, big: what's for dinner, who's cooking and how long it takes; the day's other meals under it. */
function Tonight({ meals, recipes, byId, onOpen }: { meals: KioskMeal[]; recipes: Map<string, KioskRecipe>; byId: Map<string, Member>; onOpen: (m: KioskMeal) => void }) {
  const main = starOf(meals);
  const rest = meals.filter((m) => m !== main);
  const recipe = main?.recipe_id ? recipes.get(main.recipe_id) : undefined;
  const cooks = main ? cooksOf(main, byId) : [];
  return (
    <KCard className="tide-in flex min-h-0 flex-col overflow-hidden rounded-[24px] ring-1 ring-kwater/35" style={{ "--i": 0 } as CSSProperties} aria-label="Today">
      {main ? (
        <Pressable haptics fx="tap" onClick={() => onOpen(main)} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 pb-5 pt-6 text-center">
          <span className="grid aspect-square w-[min(42%,190px)] shrink place-items-center rounded-full bg-kwater/10">
            <StepPic e={picOf(main, recipes)} className="h-[62%] w-[62%] text-[84px]" />
          </span>
          <span className="mt-2 text-[16px] font-bold text-kwater">{main.meal_type === "dinner" ? "Tonight" : `Today's ${(TYPE_NAME[main.meal_type] ?? "meal").toLowerCase()}`}</span>
          <span className="line-clamp-3 max-w-full text-balance break-words font-display text-[34px] font-extrabold leading-[1.08] tracking-tight text-ktext">{main.title}</span>
          {(cooks.length > 0 || recipe?.minutes) && (
            <span className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[17px] font-medium text-kmute">
              {cooks.length > 0 && (
                <span className="inline-flex items-center gap-2">
                  <MemberStack members={cooks} size={30} max={3} /> {names(cooks)} {cooks.length === 1 ? "is" : "are"} cooking
                </span>
              )}
              {recipe?.minutes ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-[18px] w-[18px]" /> {recipe.minutes} minutes
                </span>
              ) : null}
            </span>
          )}
          {recipe && (
            <span className="mt-3 inline-flex min-h-12 items-center gap-1.5 rounded-full bg-kwater px-6 text-[17px] font-bold text-konwater shadow-k">
              See the recipe <ChevronRight className="h-5 w-5" />
            </span>
          )}
        </Pressable>
      ) : (
        <div className="grid min-h-0 flex-1 place-items-center px-6">
          <KEmpty icon={UtensilsCrossed} title="Nothing planned for today" hint="Plan today's meals in the Harbor app." />
        </div>
      )}
      {rest.length > 0 && (
        <div className="flex shrink-0 flex-wrap justify-center gap-2 border-t border-kline-soft px-4 py-3">
          {rest.map((m) => (
            <MealChip key={m.id} meal={m} recipes={recipes} onOpen={onOpen} />
          ))}
        </div>
      )}
    </KCard>
  );
}

/** A smaller meal on a day (breakfast under tonight's dinner, a packed lunch): its picture, its name, what it is. */
function MealChip({ meal, recipes, onOpen }: { meal: KioskMeal; recipes: Map<string, KioskRecipe>; onOpen: (m: KioskMeal) => void }) {
  return (
    <Pressable haptics fx="tap" onClick={() => onOpen(meal)} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-kraise py-1 pl-2 pr-4 text-left">
      <StepPic e={picOf(meal, recipes)} className="h-8 w-8 shrink-0 text-[24px]" />
      <span className="min-w-0 truncate text-[16px] font-semibold text-ktext">{meal.title}</span>
      <span className="shrink-0 text-[14px] font-medium text-kmute">{TYPE_NAME[meal.meal_type] ?? ""}</span>
    </Pressable>
  );
}

/** One day on the board: the day, its main meal with who's cooking, and anything else planned. */
function DayRow({ i, day, today, meals, recipes, byId, onOpen }: { i: number; day: string; today: string; meals: KioskMeal[]; recipes: Map<string, KioskRecipe>; byId: Map<string, Member>; onOpen: (m: KioskMeal) => void }) {
  const n = dayNumOfKey(day);
  const main = starOf(meals);
  const rest = meals.filter((m) => m !== main);
  const cooks = main ? cooksOf(main, byId) : [];
  const name = day === today ? "Today" : n === dayNumOfKey(today) + 1 ? "Tomorrow" : WEEKDAY_LONG[weekdayOf(n)];
  return (
    <li className={cn("tide-in flex min-h-[78px] flex-[1_0_auto] items-center gap-2 border-b border-kline-soft last:border-b-0", day < today && "opacity-60")} style={{ "--i": Math.min(i + 2, 9) } as CSSProperties}>
      <p className="w-[104px] shrink-0 pl-3 leading-tight">
        <span className={cn("block text-[15px] font-semibold", day === today ? "text-kwater" : "text-kmute")}>{name}</span>
        <span className="block font-display text-[22px] font-bold tabular-nums text-ktext">
          {MONTH[Number(day.slice(5, 7)) - 1]} {Number(day.slice(8))}
        </span>
      </p>
      {main ? (
        <div className={cn("min-w-0 flex-1", rest.length > 0 ? "py-2.5" : "py-1.5")}>
          <Pressable haptics fx="tap" onClick={() => onOpen(main)} className="flex min-h-[58px] w-full min-w-0 items-center gap-3.5 rounded-[18px] px-2.5 py-1 text-left">
            <StepPic e={picOf(main, recipes)} className="h-12 w-12 shrink-0 text-[38px]" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 break-words text-[20px] font-semibold leading-tight text-ktext">{main.title}</span>
              <span className="mt-0.5 block truncate text-[15px] font-medium text-kmute">
                {TYPE_NAME[main.meal_type] ?? ""}
                {cooks.length > 0 && ` · ${names(cooks)} cooking`}
              </span>
            </span>
            {cooks.length > 0 && <MemberStack members={cooks} size={32} max={3} />}
            <ChevronRight className="h-5 w-5 shrink-0 text-ksubtle" />
          </Pressable>
          {rest.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-1 pl-2.5 pt-1">
              {rest.map((m) => (
                <MealChip key={m.id} meal={m} recipes={recipes} onOpen={onOpen} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="flex min-w-0 flex-1 items-center gap-3 px-2.5 text-[17px] font-medium text-kmute">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-kraise/70 text-kmute/70">
            <UtensilsCrossed className="h-5 w-5" strokeWidth={1.8} />
          </span>
          Nothing planned
        </p>
      )}
    </li>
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
  const has = (line: string) => added.has(line) || onList.has(line.trim().toLowerCase());
  const addOne = (line: string) => {
    if (has(line)) return;
    kiosk.addListItem(line, grocery ? { list_id: grocery.id } : { list_kind: "grocery" });
    feedback("select");
    setAdded((s) => new Set(s).add(line));
  };
  const missing = ingredients.filter((l) => !has(l));
  const steps = (recipe?.steps ?? "")
    .split(/\n+/)
    .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter(Boolean);

  return (
    <KSheet
      title={
        <span className="flex items-center gap-3 font-display text-[26px] font-bold leading-tight text-ktext">
          <StepPic e={meal.emoji ?? recipe?.emoji ?? "🍽️"} className="h-12 w-12 text-[38px]" /> {meal.title}
        </span>
      }
      onClose={onClose}
      size="lg"
      footer={
        ingredients.length > 0 ? (
          <KButton variant="primary" size="lg" className="w-full" disabled={!missing.length} onClick={() => missing.forEach(addOne)}>
            <ShoppingCart className="h-5 w-5" /> {missing.length ? `Add ${missing.length} to ${grocery?.name ?? "Groceries"}` : "It's all on the list"}
          </KButton>
        ) : undefined
      }
    >
      <div className="space-y-5 px-6 pb-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[17px] font-medium text-kmute">
          <span>{TYPE_NAME[meal.meal_type] ?? meal.meal_type}</span>
          {cooks.length > 0 && (
            <span className="inline-flex items-center gap-2">
              <Users className="h-[18px] w-[18px]" /> {cooks.map((c) => firstName(c.name)).join(" and ")} cooking
            </span>
          )}
          {recipe?.minutes ? (
            <span className="inline-flex items-center gap-2">
              <Clock className="h-[18px] w-[18px]" /> {recipe.minutes} minutes
            </span>
          ) : null}
          {recipe?.servings ? <span>Serves {recipe.servings}</span> : null}
        </div>
        {meal.notes && <p className="text-[18px] leading-relaxed text-ktext">{meal.notes}</p>}
        {ingredients.length > 0 && (
          <section>
            <h3 className="pb-1 font-display text-[20px] font-bold text-ktext">Ingredients</h3>
            <ul className="-mx-2 grid gap-x-3 sm:grid-cols-2">
              {ingredients.map((line) => {
                const have = has(line);
                return (
                  <li key={line}>
                    <Pressable haptics={!have} disabled={have} onClick={() => addOne(line)} aria-label={have ? `${line}: on the list` : `Add ${line} to groceries`} className="flex min-h-[52px] w-full items-center gap-3 rounded-[16px] px-2 text-left disabled:opacity-100">
                      {have ? (
                        <CheckDot on size={30} />
                      ) : (
                        <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-kwater/14 text-kwater">
                          <Plus className="h-[18px] w-[18px]" strokeWidth={2.6} />
                        </span>
                      )}
                      <span className={cn("min-w-0 flex-1 text-[18px] font-medium leading-snug transition-colors duration-500", have ? "text-kmute" : "text-ktext")}>{line}</span>
                    </Pressable>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {steps.length > 0 && (
          <section>
            <h3 className="pb-2 font-display text-[20px] font-bold text-ktext">How to make it</h3>
            <ol className="space-y-3">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-3.5 text-[18px] leading-relaxed text-ktext">
                  <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-kraise text-[16px] font-bold tabular-nums text-kmute">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {recipe?.notes && <p className="text-[17px] leading-relaxed text-kmute">{recipe.notes}</p>}
        {!recipe && !meal.notes && <p className="text-[17px] text-kmute">Add a recipe to this meal in the Harbor app and it shows up here.</p>}
      </div>
    </KSheet>
  );
}
