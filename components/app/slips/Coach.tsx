"use client";

import { useCallback, useRef, useState } from "react";
import { Check, Sparkles, TimerReset } from "lucide-react";
import type { CoachApply, CoachNext, CoachPlan, CoachReply, CoachWriteUp } from "@/app/api/ai/slips/route";
import { applyCue, undoCue } from "@/app/app/(parent)/slips/slip-actions";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

export type { CoachPlan, CoachWriteUp };

/** The reading the coach gives of one slip, in a parent's words. Always a guess, and it says so. */
export const READING: Record<CoachWriteUp["kind"], string> = {
  forgot: "Looks like it slipped their mind",
  drifted: "Looks like they got pulled into something else",
  chose: "Looks like a choice",
  too_hard: "The job may be too big the way it's set up",
  unclear: "Hard to tell from this",
};

type State = { busy: boolean; error: string | null; concern: string | null; write: CoachWriteUp | null; plan: CoachPlan | null };
const IDLE: State = { busy: false, error: null, concern: null, write: null, plan: null };

/** Ask the slips coach (the family's AI helper). It only reads and suggests: whatever comes
 *  back is shown to the grown-up, who decides. One ask at a time; a newer ask replaces an older. */
export function useCoach(childId: string) {
  const [state, setState] = useState<State>(IDLE);
  const turn = useRef(0);
  const ask = useCallback(
    async (kind: "write" | "plan", text?: string) => {
      const mine = ++turn.current;
      setState({ ...IDLE, busy: true });
      try {
        const res = await fetch("/api/ai/slips", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, childId, text }) });
        const j = (await res.json().catch(() => null)) as CoachReply | null;
        if (mine !== turn.current) return;
        if (!j) setState({ ...IDLE, error: "That didn't come through. Try again." });
        else if (!j.ok) setState({ ...IDLE, error: j.error });
        else if ("concern" in j) setState({ ...IDLE, concern: j.concern });
        else if ("write" in j) setState({ ...IDLE, write: j.write });
        else setState({ ...IDLE, plan: j.plan });
      } catch {
        if (mine === turn.current) setState({ ...IDLE, error: "Couldn't reach Harbor. Check your connection and try again." });
      }
    },
    [childId],
  );
  const clear = useCallback(() => {
    turn.current++;
    setState(IDLE);
  }, []);
  return { ...state, ask, clear };
}

/** While the coach is thinking: say so, plainly (it takes a few seconds). */
export function CoachBusy({ what = "Reading it over" }: { what?: string }) {
  return (
    <p className="flex items-center gap-2.5 rounded-xl border border-line bg-surface-2/50 px-3.5 py-3 text-sm font-medium text-fg-muted" role="status">
      <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-accent" aria-hidden />
      {what}. This takes a few seconds.
    </p>
  );
}

/** When what was written sounds like more than a slip: no plan, just where to turn. */
export function CoachConcern({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-beacon/45 bg-beacon/10 px-3.5 py-3" role="status">
      <p className="text-[15px] font-semibold text-fg">This sounds like more than a slip</p>
      <p className="mt-1 text-sm leading-relaxed text-fg-muted">{text}</p>
    </div>
  );
}

const applyWords = (a: CoachApply) => (a.kind === "new_step" ? `Add "${a.label}" to ${a.routine}${a.minutes > 0 ? ` · ${a.minutes} min timer` : ""}` : `Give "${a.label}" a ${a.minutes} min timer`);

/** What to set up so it goes better next time. Where Harbor can do it (a step on a routine, a
 *  timer the kid can see), there's a button that does: one tap, with Undo. */
export function CoachNextList({ kidId, items }: { kidId: string; items: CoachNext[] }) {
  const { run, pending } = useQuickAction();
  const [done, setDone] = useState<number[]>([]);
  if (!items.length) return null;
  const apply = (i: number, a: CoachApply) => {
    let made: { id: string; prev: number | null } | null = null;
    run(
      async () => {
        const r = await applyCue(kidId, a.kind === "new_step" ? { kind: "new_step", routineId: a.routineId, label: a.label, minutes: a.minutes } : { kind: "step_timer", stepId: a.stepId, minutes: a.minutes });
        if (r.ok && r.id) made = { id: r.id, prev: r.prev ?? null };
        return r;
      },
      {
        onDone: () => setDone((d) => [...d, i]),
        undo: async () => {
          if (!made) return { ok: true };
          const u = await undoCue(kidId, made.id, a.kind === "new_step" ? { added: true } : { added: false, prev: made.prev });
          if (u.ok) setDone((d) => d.filter((x) => x !== i));
          return u;
        },
      },
    );
  };
  return (
    <ol className="space-y-2.5">
      {items.map((n, i) => (
        <li key={i} className="rounded-xl border border-line bg-surface px-3.5 py-3">
          <p className="text-[15px] font-semibold leading-snug text-fg">{n.title}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-fg-muted">{n.how}</p>
          {n.apply &&
            (done.includes(i) ? (
              <p className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-semibold text-good">
                <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden /> Done
              </p>
            ) : (
              <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => apply(i, n.apply!)} className={cn("mt-2.5 h-auto min-h-11 max-w-full whitespace-normal py-2 text-left")}>
                <TimerReset className="h-4 w-4 shrink-0 text-accent" aria-hidden />
                <span className="min-w-0">{applyWords(n.apply)}</span>
              </Button>
            ))}
        </li>
      ))}
    </ol>
  );
}

/** A small labeled block of the coach's words. */
export function CoachSaid({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">{label}</p>
      <p className="mt-1 text-[15px] leading-relaxed text-fg">{children}</p>
    </div>
  );
}

/** The line under anything the coach wrote: what it is, and what it isn't. */
export function CoachNote() {
  return <p className="text-xs leading-relaxed text-fg-subtle">Suggestions from an AI helper, from your own notes. A guess to try, not a diagnosis or medical advice.</p>;
}
