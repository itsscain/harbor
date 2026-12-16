"use client";

import { useState } from "react";
import { Anchor, Award, Binoculars, ChevronRight, Compass, Flag, Landmark, LifeBuoy, Lightbulb, Medal, Sailboat, Ship, ShipWheel, type LucideIcon } from "lucide-react";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Stepper } from "@/components/ui/Stepper";
import { Toggle } from "@/components/ui/Toggle";
import { Field, Input } from "@/components/ui/primitives";
import { Disclosure } from "@/components/app/Disclosure";
import { saveVoyage } from "@/app/app/(parent)/store/store-actions";
import { MILES, PERK_MAX, RANKS, standing, toNextWords, weekStars, type RankKey, type VoyageSettings } from "@/lib/voyage";

/** Each rank's mark: the same ones the wall draws (components/kiosk/voyage/RankMark.tsx). */
export const RANK_ICON: Record<RankKey, LucideIcon> = {
  deckhand: Anchor,
  sailor: Sailboat,
  lookout: Binoculars,
  navigator: Compass,
  bosun: LifeBuoy,
  mate: Ship,
  skipper: ShipWheel,
  captain: Medal,
  commodore: Flag,
  admiral: Award,
  harbormaster: Landmark,
  keeper: Lightbulb,
};

export type RankKid = { id: string; name: string; miles: number | null };

/** A kid's rank in a few words, for a row: "Navigator · 77 miles to Bosun". */
export function rankWords(miles: number | null | undefined): string | null {
  if (miles == null) return null;
  const s = standing(miles);
  return `${s.rank.name} · ${toNextWords(s)}`;
}

/** Rewards → Ranks: where each kid stands, what a rank brings in this family, and the week's goal. */
export function RanksCard({ kids, voyage, step }: { kids: RankKid[]; voyage: VoyageSettings; /** What a finished step earns in this house. */ step: number }) {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(voyage.on);
  const [weekOn, setWeekOn] = useState(voyage.week.on);
  const known = kids.filter((k) => k.miles != null);
  const summary = !voyage.on ? "Kids don't see ranks on the wall" : known.length ? known.map((k) => `${k.name.split(" ")[0]}: ${standing(k.miles!).rank.name}`).join(" · ") : "Every step a kid finishes moves them up";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left transition hover:bg-surface-2">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent" aria-hidden>
          <Compass className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-semibold text-fg">Ranks</span>
            {!voyage.on && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-bold text-fg-muted">Off</span>}
          </span>
          <span className="block truncate text-sm text-fg-muted">{summary}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Ranks" description="Everything a kid finishes moves them along one long voyage, counted in sea miles. Stars get spent. Miles don't, and nothing takes them away, so a hard day can't undo a rank.">
        <ActionForm action={saveVoyage} className="space-y-5">
          {known.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {known.map((k) => {
                const s = standing(k.miles!);
                const Icon = RANK_ICON[s.rank.key];
                return (
                  <li key={k.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent" aria-hidden>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">
                        {k.name.split(" ")[0]} · {s.rank.name}
                      </span>
                      <span className="mt-1.5 flex items-center gap-2 text-sm text-fg-muted">
                        <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-surface-2">
                          <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(Math.max(0.04, s.share) * 100)}%` }} />
                        </span>
                        <span className="truncate">
                          {s.miles.toLocaleString("en-US")} miles · {toNextWords(s)}
                        </span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="rounded-xl border border-line px-3.5">
            <Toggle checked={on} onChange={setOn} name="on" label="Show ranks on the wall" hint="On each kid's spot on Today, on their own screen, and a short moment when someone makes a new rank." className="py-2.5" />
          </div>

          <div>
            <p className="text-sm font-semibold text-fg">What moves a kid along</p>
            <p className="mt-1 text-sm leading-relaxed text-fg-muted">
              A routine step {MILES.step} mile · a chore {MILES.chore} · a lesson {MILES.learn} · a star you give for something done right {MILES.praise} · a good day {MILES.goodDay} · a full week {MILES.week}. Un-ticking a step takes its own mile back. Nothing else does.
            </p>
          </div>

          <div className="rounded-xl border border-line">
            <Disclosure summary={<span className="text-[15px] font-semibold text-fg">What a rank brings</span>} bodyClassName="space-y-3 px-4 pb-4">
              <p className="text-sm leading-relaxed text-fg-muted">Optional, and yours to choose: a later bedtime on Fridays, picking the movie, a new job they&apos;re trusted with. The wall shows it beside the rank, so a kid can see what the next one brings.</p>
              {RANKS.slice(1).map((r) => {
                const Icon = RANK_ICON[r.key];
                return (
                  <Field key={r.key} label={`${r.name} · ${r.at.toLocaleString("en-US")} miles`} htmlFor={`perk-${r.key}`}>
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden />
                      <Input id={`perk-${r.key}`} name={`perk_${r.key}`} maxLength={PERK_MAX} defaultValue={voyage.perks[r.key] ?? ""} placeholder="Nothing extra" className="flex-1" />
                    </span>
                  </Field>
                );
              })}
            </Disclosure>
          </div>

          <div className="space-y-4 rounded-xl border border-line px-3.5 py-3">
            <Toggle checked={weekOn} onChange={setWeekOn} name="week_on" label="A goal for the week" hint="Counts good days, Monday to Sunday. It has rest days in it on purpose: a week isn't lost to one hard day." />
            {weekOn && (
              <>
                <Field label="Good days that make a full week">
                  <Stepper name="week_days" defaultValue={voyage.week.days} min={3} max={7} label="Days" />
                </Field>
                <Field label="A full week brings" hint={`Stars, given the evening the goal is made, with ${MILES.week} miles. A good day is a day's score at or over that kid's own line, so this needs the day's score on (More, then Behavior).`}>
                  <Stepper name="week_stars" defaultValue={weekStars(voyage.week, step)} min={0} max={500} presets={[step * 3, step * 5, step * 10].filter((n, i, a) => n > 0 && a.indexOf(n) === i)} suffix="★" label="Stars" />
                </Field>
              </>
            )}
          </div>

          <FormError />
          <SheetActions>
            <SubmitButton size="lg" className="w-full sm:w-auto" confirmSaved={false}>
              Save
            </SubmitButton>
          </SheetActions>
        </ActionForm>
      </Sheet>
    </>
  );
}
