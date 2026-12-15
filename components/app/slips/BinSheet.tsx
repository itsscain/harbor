"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup } from "@/components/ui/Chips";
import { Toggle } from "@/components/ui/Toggle";
import { DateChips } from "@/components/ui/DateChips";
import { Field, Input } from "@/components/ui/primitives";
import { Pic } from "@/components/ui/Pic";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { addThing, putInBin, removeThing } from "@/app/app/(parent)/slips/slip-actions";
import { BIN_MOST, THING_STARTERS, binSuggest, type Thing } from "@/lib/slips";
import { formatTimeInTz, wallTimeToUtcMs } from "@/lib/tz";
import { cn } from "@/lib/cn";

/** Put something of a kid's in the bin. One decision, one clock: what (up to three things), and
 *  the exact time it comes back: tonight, tomorrow morning, or a time you pick, three days at the
 *  very most. It can come back sooner once everything is made right. Their screen shows all of
 *  it, so the end is never a surprise. */
export function BinSheet({ open, onClose, kid, things, toFix, now, tz }: { open: boolean; onClose: () => void; kid: { id: string; name: string }; things: Thing[]; /** Slips they still have to make right. */ toFix: number; now: number; tz: string }) {
  const { run, pending } = useQuickAction();
  const [picked, setPicked] = useState<string[]>([]);
  const suggest = binSuggest(now, tz);
  const [when, setWhen] = useState<"tonight" | "morning" | "pick">(suggest.tonight ? "tonight" : "morning");
  const [early, setEarly] = useState(toFix > 0);
  const [adding, setAdding] = useState(things.length === 0);
  const said = (naive: string) => formatTimeInTz(wallTimeToUtcMs(naive, tz), tz);
  const left = THING_STARTERS.filter((s) => !things.some((t) => t.name.toLowerCase() === s.name.toLowerCase()));

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= BIN_MOST ? p : [...p, id]));

  return (
    <Sheet open={open} onClose={onClose} title={`${kid.name}'s bin`} description={`What goes in, and exactly when it comes back. ${kid.name}'s screen shows both.`}>
      <div className="space-y-5">
        <Field label="What goes in" hint={`Up to ${BIN_MOST}, as one decision with one clock. Never something they need: food, sleep, school things, a comfort item or medicine.`}>
          <div className="flex flex-wrap gap-2">
            {things.map((t) => {
              const on = picked.includes(t.id);
              return (
                <span key={t.id} className={cn("inline-flex items-center overflow-hidden rounded-full border text-sm font-semibold transition", on ? "border-accent bg-accent/15 text-fg" : "border-line-strong bg-surface text-fg")}>
                  <button type="button" onClick={() => toggle(t.id)} aria-pressed={on} className="tap flex min-h-11 items-center gap-2 pl-3 pr-2">
                    <Pic e={t.pic} className="h-5 w-5" /> {t.name}
                  </button>
                  <button type="button" disabled={pending} onClick={() => run(() => removeThing(kid.id, t.id), { success: `${t.name} is off their list`, optimistic: () => setPicked((p) => p.filter((x) => x !== t.id)) })} aria-label={`Take ${t.name} off ${kid.name}'s list of things`} className="tap grid min-h-11 w-9 place-items-center text-fg-subtle hover:text-fg">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </span>
              );
            })}
            {!adding && (
              <button type="button" onClick={() => setAdding(true)} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 text-sm font-semibold text-accent">
                <Plus className="h-4 w-4" aria-hidden /> Add a thing
              </button>
            )}
          </div>
        </Field>

        {adding && (
          <div className="row-settle space-y-3 rounded-2xl border border-line bg-surface-2/40 p-3">
            <p className="text-sm font-semibold text-fg">Add one of {kid.name}&apos;s things</p>
            <div className="flex flex-wrap gap-2">
              {left.slice(0, 8).map((s) => (
                <button
                  key={s.name}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    const fd = new FormData();
                    fd.set("name", s.name);
                    fd.set("pic", s.pic);
                    run(() => addThing(kid.id, fd), { success: `${s.name} added` });
                  }}
                  className="tap inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-3 text-sm font-semibold text-fg transition hover:border-accent/50 disabled:opacity-60"
                >
                  <Pic e={s.pic} className="h-5 w-5" /> {s.name}
                </button>
              ))}
            </div>
            <ActionForm action={addThing.bind(null, kid.id)} className="flex items-end gap-2" resetOnSuccess closeOnSuccess={false}>
              <Field label="Or name it" htmlFor={`thing-${kid.id}`} className="min-w-0 flex-1">
                <Input id={`thing-${kid.id}`} name="name" maxLength={40} placeholder="Skateboard" />
              </Field>
              <SubmitButton variant="secondary">Add</SubmitButton>
            </ActionForm>
          </div>
        )}

        <ActionForm action={putInBin.bind(null, kid.id)} className="space-y-5">
          <input type="hidden" name="things" value={JSON.stringify(picked)} />
          <input type="hidden" name="when" value={when} />
          <Field label="It comes back">
            <ChipGroup
              value={when}
              onChange={(v) => setWhen((v[0] as typeof when) ?? "morning")}
              options={[
                ...(suggest.tonight ? [{ value: "tonight", label: `Tonight at ${said(suggest.tonight)}` }] : []),
                { value: "morning", label: `Tomorrow at ${said(suggest.morning)}` },
                { value: "pick", label: "Another time" },
              ]}
            />
          </Field>
          {when === "pick" && (
            <>
              <Field label="Which day?">
                <DateChips tz={tz} name="date" defaultValue={suggest.morning.slice(0, 10)} />
              </Field>
              <Field label="What time?" htmlFor={`bt-${kid.id}`} hint="Three days is the longest. Short works as well as long, and a kid can see the end of it.">
                <Input id={`bt-${kid.id}`} name="time" type="time" required defaultValue="07:00" />
              </Field>
            </>
          )}
          {toFix > 0 && (
            <>
              <Toggle checked={early} onChange={setEarly} label="Sooner, once everything is made right" hint={`${kid.name} has ${toFix} ${toFix === 1 ? "slip" : "slips"} to make right. Fixing ${toFix === 1 ? "it" : "them"} brings it back early.`} />
              <input type="hidden" name="early" value={early ? "on" : ""} />
            </>
          )}
          <Field label="Why (optional)" htmlFor={`br-${kid.id}`} hint={`${kid.name} sees this under it. Say what happened, in a few words.`}>
            <Input id={`br-${kid.id}`} name="reason" maxLength={120} placeholder="Screens before chores" />
          </Field>
          <FormError />
          <SheetActions>
            <SubmitButton>Put it in the bin</SubmitButton>
          </SheetActions>
        </ActionForm>
      </div>
    </Sheet>
  );
}
