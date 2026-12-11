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
import { KButton, KEmpty, KIconButton, KPageHead, KSheet } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/** Eaten in this order. */
const TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
const TYPE_NAME: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function weekFrom(day: string, offset: number): string[] {
  const n = dayNumOfKey(day) + offset * 7;
  const monday = n - ((weekdayOf(n) + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => keyOfDay(monday + i));
}
const short = (key: string) => `${MONTH[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8))}`;

/** MEALS — the week's menu board: a card per day, today's the widest. Tap a meal for its recipe;
 *  its ingredients go onto Groceries in a tap. Planned on the phone. */
export function MealsView({ kiosk, byId }: { kiosk: Kiosk; byId: Map<string, Member> }) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<KioskMeal | null>(null);
  const state = kiosk.state;
  const today = state ? serviceDay(state) : "";
  const days = useMemo(() => (today ? weekFrom(today, offset) : []), [today, offset]);
  if (!state) return null;
  const meals = (state.snapshot.meals ?? []).filter((m) => days.includes(m.date));
  const recipes = new Map((state.snapshot.recipes ?? []).map((r) => [r.id, r]));
  const tonight = (state.snapshot.meals ?? []).filter((m) => m.date === today && m.meal_type === "dinner");
  const when = offset === 0 ? "This week" : offset === 1 ? "Next week" : offset === -1 ? "Last week" : `${short(days[0])} – ${short(days[6])}`;

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-hidden px-5 pb-5 pt-1">
      <KPageHead
        title="Meals"
        sub={tonight.length ? `Tonight: ${tonight.map((m) => m.title).join(" and ")}` : "Nothing planned for tonight yet"}
        right={
          <div className="flex items-center gap-2">
            <KIconButton variant="panel" onClick={() => setOffset((o) => Math.max(-4, o - 1))} aria-label="The week before">
              <ChevronLeft className="h-5 w-5" />
            </KIconButton>
            <span key={offset} className="tide-fade min-w-[112px] text-center text-[17px] font-semibold text-ktext">
              {when}
            </span>
            <KIconButton variant="panel" onClick={() => setOffset((o) => Math.min(8, o + 1))} aria-label="The week after">
              <ChevronRight className="h-5 w-5" />
            </KIconButton>
          </div>
        }
      />

      {meals.length === 0 ? (
        <div key={offset} className="tide-fade grid min-h-0 flex-1 place-items-center">
          <KEmpty icon={UtensilsCrossed} title={offset === 0 ? "Nothing planned this week yet" : "Nothing planned that week"} hint="Plan meals in the Harbor app and they show up here." />
        </div>
      ) : (
      <div
        key={offset}
        className="soft-scroll -mx-2 -my-1 grid min-h-0 flex-1 auto-rows-fr grid-cols-[var(--days)] gap-3 overflow-y-auto px-2 py-2 portrait:auto-rows-auto portrait:grid-cols-2"
        style={{ "--days": days.map((d) => (d === today ? "minmax(0,1.55fr)" : "minmax(0,1fr)")).join(" ") } as CSSProperties}
      >
        {days.map((d, i) => (
          <DayCard
            key={d}
            i={i}
            day={d}
            today={today}
            meals={TYPES.flatMap((t) => meals.filter((m) => m.date === d && m.meal_type === t).sort((a, b) => a.sort_order - b.sort_order))}
            recipes={recipes}
            byId={byId}
            onOpen={setOpen}
          />
        ))}
      </div>
      )}

      {open && <MealSheet meal={open} recipe={open.recipe_id ? recipes.get(open.recipe_id) : undefined} byId={byId} kiosk={kiosk} onClose={() => setOpen(null)} />}
    </div>
  );
}

function DayCard({
  i,
  day,
  today,
  meals,
  recipes,
  byId,
  onOpen,
}: {
  i: number;
  day: string;
  today: string;
  meals: KioskMeal[];
  recipes: Map<string, KioskRecipe>;
  byId: Map<string, Member>;
  onOpen: (m: KioskMeal) => void;
}) {
  const now = day === today;
  return (
    <section
      aria-label={now ? "Today" : `${WEEKDAY[weekdayOf(dayNumOfKey(day))]} ${short(day)}`}
      className={cn("tide-in flex min-h-0 min-w-0 flex-col rounded-[24px] p-2 shadow-k ring-1", now ? "bg-kpanel ring-kwater/45 portrait:col-span-2" : "bg-kpanel/80 ring-kline/40")}
      style={{ "--i": i } as CSSProperties}
    >
      <p className={cn("flex items-baseline justify-center gap-2 pb-1.5 pt-2", day < today && "opacity-50")}>
        <span className={cn("text-[16px] font-semibold", now ? "text-kwater" : "text-kmute")}>{now ? "Today" : WEEKDAY[weekdayOf(dayNumOfKey(day))]}</span>
        <span className="font-display text-[22px] font-bold tabular-nums leading-none text-ktext">{Number(day.slice(8))}</span>
      </p>
      <div className={cn("flex min-h-0 flex-1 flex-col gap-1.5", day < today && "opacity-50")}>
        {meals.length === 0 ? (
          <div className="grid flex-1 place-items-center text-kmute/40 portrait:min-h-[90px]">
            <UtensilsCrossed className="h-7 w-7" strokeWidth={1.6} aria-label="Nothing planned" />
          </div>
        ) : (
          meals.map((m) => {
            const cooks = (m.cook_ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Member[];
            const pic = m.emoji ?? (m.recipe_id ? recipes.get(m.recipe_id)?.emoji : null) ?? "🍽️";
            const main = m.meal_type === "dinner";
            return (
              <Pressable
                key={m.id}
                haptics
                fx="tap"
                onClick={() => onOpen(m)}
                className={cn(
                  "flex min-h-[84px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[18px] px-2 py-3 text-center",
                  main ? "flex-[2_1_0%]" : "flex-[1_1_0%]",
                  now && main && "bg-kwater/10",
                )}
              >
                <StepPic e={pic} className={cn(now && main ? "h-[76px] w-[76px] text-[58px]" : main ? "h-14 w-14 text-[42px]" : "h-10 w-10 text-[30px]")} />
                <span className={cn("line-clamp-3 max-w-full shrink-0 break-words font-semibold leading-tight text-ktext", now && main ? "font-display text-[22px]" : "text-[16px]")}>{m.title}</span>
                <span className="text-[14px] font-medium leading-none text-kmute">{TYPE_NAME[m.meal_type] ?? ""}</span>
                {cooks.length > 0 && <MemberStack members={cooks} size={26} max={3} />}
              </Pressable>
            );
          })
        )}
      </div>
    </section>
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
