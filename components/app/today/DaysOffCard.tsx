"use client";

import { useOptimistic, useState } from "react";
import { CalendarPlus, X } from "lucide-react";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChildChips, type ChipChild } from "@/components/ui/Chips";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { addDaysOff, removeDaysOff, setDayOffToday } from "@/app/app/(parent)/quick-actions";
import type { TodayModel } from "@/lib/today";

/** Days off school — a snow day, a sick day, a whole break. One switch for today; a sheet for a
 *  stretch of days (or for one kid who's home). On a day off the school-day routines rest on every
 *  screen and the weekend ones run instead. */
export function DaysOffCard({ daysOff, kids, todayKey, bare = false }: { daysOff: TodayModel["daysOff"]; kids: ChipChild[]; todayKey: string; /** Inside a sheet: no card of its own. */ bare?: boolean }) {
  const { run, pending } = useQuickAction();
  const [today, setToday] = useOptimistic(daysOff.today, (_: boolean, next: boolean) => next);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, k) => [...cur, k]);
  const [planning, setPlanning] = useState(false);
  const keyOf = (d: { from: string; to: string; who: string[] }) => `${d.from}:${d.to}:${d.who.join(",")}`;
  // Today's own switch already says "today"; the list is what else is coming (and anyone home).
  const list = daysOff.list.filter((d) => !gone.includes(keyOf(d)) && !(d.from === todayKey && d.to === todayKey && d.who.length === 0));

  return (
    <div className={bare ? "-my-1.5" : "rounded-2xl border border-line bg-surface px-4 py-1.5"}>
      <Toggle
        checked={today}
        onChange={(on) => run(() => setDayOffToday(on), { optimistic: () => setToday(on), undo: () => setDayOffToday(!on) })}
        label="No school today"
        hint="School-day routines rest; the weekend ones run instead."
      />
      {list.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {list.map((d) => (
            <li key={keyOf(d)} className="flex min-h-12 items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-fg">{d.label ?? (d.who.length ? `${d.who.join(", ")} home` : "Day off")}</span>
                <span className="block truncate text-sm text-fg-muted">
                  {d.span}
                  {d.label && d.who.length > 0 && ` · ${d.who.join(", ")}`}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${d.label ?? "this day off"}`}
                disabled={pending}
                onClick={() => run(() => removeDaysOff({ from: d.from, to: d.to }), { optimistic: () => hide(keyOf(d)), success: "Removed" })}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-subtle transition hover:bg-surface-2 hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-line py-1.5">
        <Button variant="ghost" size="sm" onClick={() => setPlanning(true)}>
          <CalendarPlus className="h-4 w-4" /> Plan a break or a day at home
        </Button>
      </div>

      <Sheet open={planning} onClose={() => setPlanning(false)} title="Days off school" description="A break, a holiday, or one kid home sick. School-day routines rest on those days.">
        <ActionForm action={addDaysOff} className="space-y-5">
          <Field label="What is it? (optional)" htmlFor="do-label">
            <Input id="do-label" name="label" maxLength={40} placeholder="Christmas break, Snow day…" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" htmlFor="do-from">
              <Input id="do-from" name="from" type="date" required defaultValue={todayKey} min={todayKey} />
            </Field>
            <Field label="Through" htmlFor="do-to">
              <Input id="do-to" name="to" type="date" required defaultValue={todayKey} min={todayKey} />
            </Field>
          </div>
          {kids.length > 1 && (
            <Field label="Who's off?" hint="Everyone, or just the kid who's home.">
              <ChildChips name="who" kids={kids} everyone everyoneLabel="Everyone" defaultValue="" />
            </Field>
          )}
          <FormError />
          <SheetActions>
            <SubmitButton size="lg" className="w-full sm:w-auto">
              Save
            </SubmitButton>
          </SheetActions>
        </ActionForm>
      </Sheet>
    </div>
  );
}
