"use client";

import { useOptimistic, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { MiniAvatar } from "@/components/ui/Chips";
import { Sheet } from "@/components/ui/Sheet";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { markPersonStep } from "@/app/app/(parent)/quick-actions";
import { markFamilyChore } from "@/app/app/(parent)/chores/chore-actions";
import type { GrownupItem, TodayGrownup } from "@/lib/today";
import { Pic } from "@/components/ui/Pic";
import { cn } from "@/lib/cn";

/** One grown-up, right now — for whoever is looking after them, or for themselves: how far along
 *  their day is, the last thing they checked off (and when), and what's next. Tapping opens the
 *  whole day, where anything can be marked for them (it shows on their wall within a second). */
export function GrownupNow({ person, row = false }: { person: TodayGrownup; /** One of several in a shared card (no card of its own). */ row?: boolean }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useQuickAction();
  // What was just tapped shows right away; the real answer follows.
  const [flips, flip] = useOptimistic<Record<string, boolean>, { id: string; done: boolean }>({}, (cur, f) => ({ ...cur, [f.id]: f.done }));
  const isDone = (i: GrownupItem) => flips[i.id] ?? i.done;
  const items = person.groups.flatMap((g) => g.items);
  const done = items.filter(isDone).length;
  const pct = Math.round((done / Math.max(1, person.total)) * 100);
  const tint = person.color ?? "#56c7e0";

  const toggle = (i: GrownupItem) => {
    const to = !isDone(i);
    run(
      async () => {
        const r = i.kind === "step" ? await markPersonStep({ personId: person.id, stepId: i.id, done: to }) : await markFamilyChore(i.id, person.id, to);
        return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
      },
      { optimistic: () => flip({ id: i.id, done: to }), success: false },
    );
  };

  return (
    <div className={row ? "px-4 py-3" : "rounded-2xl border border-line bg-surface p-4"}>
      <button type="button" onClick={() => setOpen(true)} className="tap -m-1 flex w-[calc(100%+0.5rem)] items-center gap-3 rounded-xl p-1 text-left" aria-label={`Open ${person.name}'s day`}>
        <MiniAvatar kid={person} size={row ? 44 : 48} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-semibold text-fg">{person.name}</span>
          <span className="line-clamp-2 block text-sm leading-snug text-fg-muted">
            {person.next ? (
              <>
                Next: <span className="text-fg">{person.next.label}</span>
                {person.next.hint && <span className={cn(person.next.late && "font-medium text-beacon")}> · {person.next.hint}</span>}
              </>
            ) : (
              <span className="font-medium text-good">All done today</span>
            )}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-sm font-bold tabular-nums text-fg">
          {done}/{person.total}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
      </button>
      <div className={cn("overflow-hidden rounded-full bg-surface-2", row ? "ml-[3.5rem] mt-1.5 h-1.5" : "mt-3 h-2")} role="progressbar" aria-label={`${person.name}'s day`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full origin-left rounded-full transition-transform duration-700 ease-[var(--ease-tide)]" style={{ transform: `scaleX(${pct / 100})`, background: tint }} />
      </div>
      {person.last && (
        <p className={cn("flex items-center gap-1.5 text-sm text-fg-muted", row ? "ml-[3.5rem] mt-1.5" : "mt-2.5")}>
          <Check className="h-4 w-4 shrink-0 text-good" strokeWidth={2.6} aria-hidden />
          <span className="min-w-0 truncate">
            <span className="text-fg">{person.last.label}</span> · {person.last.time}
          </span>
        </p>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title={`${person.name}'s day`} description="What's done, and when. Tap one to mark it for them — it shows on the wall right away.">
        <div className="space-y-5 pb-1">
          {person.groups.map((g) => (
            <section key={g.key}>
              <h3 className="mb-2 flex items-baseline gap-2 font-semibold text-fg">
                {g.title}
                {g.hint && <span className={cn("text-sm font-medium", g.phase === "late" ? "text-beacon" : "text-fg-muted")}>{g.hint}</span>}
              </h3>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {g.items.map((i) => {
                  const on = isDone(i);
                  return (
                    <li key={i.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        disabled={pending}
                        onClick={() => toggle(i)}
                        className="tap flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left transition hover:bg-surface-2 disabled:opacity-70"
                      >
                        <span
                          className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-colors duration-300", on ? "border-transparent text-white" : "border-line-strong text-transparent")}
                          style={on ? { background: tint } : undefined}
                          aria-hidden
                        >
                          <Check className="h-4 w-4" strokeWidth={3} />
                        </span>
                        {i.icon && <Pic e={i.icon} className={cn("h-7 w-7 transition-opacity", on && "opacity-50")} />}
                        <span className={cn("min-w-0 flex-1 truncate text-[15px]", on ? "text-fg-muted" : "text-fg")}>{i.label}</span>
                        {on && <span className="shrink-0 text-sm font-medium tabular-nums text-good">{i.done && i.time ? i.time : "Done"}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
