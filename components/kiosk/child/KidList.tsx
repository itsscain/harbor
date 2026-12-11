"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Lock, ShieldCheck, Star, Users } from "lucide-react";
import type { KioskChore, KioskRoutine, KioskStep } from "@/lib/kiosk/types";
import { memberInk, memberTint, onColor } from "@/lib/kiosk/colors";
import { StepPic } from "../StepPic";
import { DrawCheck } from "../fx/DrawCheck";
import { Ring } from "../fx/Ring";
import { useGlide } from "../fx/useGlide";
import { cn } from "@/lib/cn";

export type KidStepRow = { step: KioskStep; state: "done" | "now" | "next" | "paused" };
export type KidRoutineRow = {
  routine: KioskRoutine;
  steps: KidStepRow[];
  done: number;
  total: number;
  status: "done" | "open" | "later" | "missed";
  /** "until 8:00 AM", "at 6:30 PM", "Done" — when it is. */
  note: string;
};
export type KidChoreRow = { chore: KioskChore; done: boolean; anyone: boolean };

/** A kid's whole day down the side of their screen: each routine in order (the one on the big
 *  card unfolds into its path of steps), then their chores. Tapping anything puts it on the big
 *  card — nothing here checks itself off by accident. */
export function KidList({
  rows,
  open,
  tone,
  chores,
  choresDone,
  choresTotal,
  picked,
  onOpen,
  onStep,
  onChore,
  children,
}: {
  rows: KidRoutineRow[];
  /** The routine on the big card. */
  open: string | null;
  tone: string;
  chores: KidChoreRow[];
  choresDone: number;
  choresTotal: number;
  /** The chore on the big card, if it's a chore. */
  picked: string | null;
  onOpen: (routineId: string) => void;
  onStep: (step: KioskStep, state: KidStepRow["state"]) => void;
  onChore: (chore: KioskChore) => void;
  children?: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const now = picked ?? rows.find((r) => r.routine.id === open)?.steps.find((s) => s.state === "now")?.step.id ?? null;
  // Keep the current step in view (only when this list is what scrolls, not the page): from the
  // routine's name down if it all fits, else with the step a little above the middle.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const box = scroller.current;
      if (!box || box.scrollHeight <= box.clientHeight + 4) return;
      const find = (sel: string) => box.querySelector<HTMLElement>(sel);
      const el = now ? find(`[data-row="${CSS.escape(now)}"]`) : null;
      const head = open && !picked ? find(`[data-routine="${CSS.escape(open)}"]`) : null;
      if (!el && !head) return;
      const top = (n: HTMLElement) => n.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      const from = head ? top(head) - 10 : null;
      const row = el ? top(el) : null;
      const fits = from != null && (row == null || !el || row + el.offsetHeight + 60 - from <= box.clientHeight);
      const want = fits ? from! : (row ?? 0) - box.clientHeight * 0.42;
      // Not enough below to bring it that far up? Then show the day from its start, as long as
      // the step is in view there: a half-cut row on top reads as a mistake.
      const end = row != null && el ? row + el.offsetHeight : (from ?? 0) + 74;
      const short = want > box.scrollHeight - box.clientHeight && end + 28 <= box.clientHeight;
      box.scrollTo({ top: short ? 0 : want, behavior: "smooth" });
    }, 680); // after the fold has opened
    return () => window.clearTimeout(t);
  }, [now, open, picked]);

  return (
    <aside className="kid-list tide-in" style={{ "--i": 3, "--tone": tone } as CSSProperties} aria-label="Today">
      <div ref={scroller} className="kid-list__scroll soft-scroll">
        {rows.map((r) => (
          <RoutineFold key={r.routine.id} row={r} open={r.routine.id === open} tone={tone} quiet={picked != null} onOpen={() => onOpen(r.routine.id)} onStep={onStep} />
        ))}

        {chores.length > 0 && (
          <section className={cn(rows.length > 0 && "mt-2 border-t border-kline/60 pt-3")}>
            <div className="mb-1.5 flex items-baseline justify-between px-3">
              <h2 className="font-display text-[18px] font-bold text-ktext">Chores</h2>
              {choresTotal > 0 && (
                <span className="text-[14px] font-semibold tabular-nums text-kmute">
                  {choresDone} of {choresTotal}
                </span>
              )}
            </div>
            {chores.map(({ chore, done, anyone }) => {
              const on = picked === chore.id;
              return (
                <button
                  key={chore.id}
                  type="button"
                  data-row={chore.id}
                  data-done={done || undefined}
                  disabled={done}
                  onClick={() => onChore(chore)}
                  aria-label={`${chore.title}${done ? ", done" : ""}`}
                  className="kid-row kiosk-tap"
                  style={on ? { background: memberTint(tone, 17), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, 42)}` } : undefined}
                >
                  <Dot done={done} tone={tone} />
                  <StepPic e={chore.icon ?? "🧹"} className={cn("kid-row__pic transition-opacity duration-700", done && "opacity-45")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("kid-row__label font-semibold", done ? "text-kmute line-through decoration-2" : "text-ktext")}>{chore.title}</span>
                    {anyone && !done && (
                      <span className="flex items-center gap-1 text-[13px] font-medium text-kmute">
                        <Users className="h-3.5 w-3.5" /> Anyone can
                      </span>
                    )}
                  </span>
                  {chore.requires_approval && !done && <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-ksubtle" aria-label="A grown-up says OK" />}
                  {chore.points > 0 && !done && (
                    <span className="flex shrink-0 items-center gap-1 text-[15px] font-bold text-kbeacon">
                      <Star className="h-4 w-4 fill-current" /> {chore.points}
                    </span>
                  )}
                </button>
              );
            })}
          </section>
        )}
      </div>
      {children && <div className="kid-list__foot">{children}</div>}
    </aside>
  );
}

function RoutineFold({ row, open, tone, quiet, onOpen, onStep }: { row: KidRoutineRow; open: boolean; tone: string; quiet: boolean; onOpen: () => void; onStep: (step: KioskStep, state: KidStepRow["state"]) => void }) {
  const done = row.status === "done";
  return (
    <section>
      <button type="button" onClick={onOpen} aria-expanded={open} className="kid-head kiosk-tap" data-routine={row.routine.id} data-open={open || undefined}>
        <Ring value={row.total ? row.done / row.total : 0} size={40} stroke={4.5} color={tone} track="var(--k-tide-track)">
          {done ? (
            <DrawCheck className="h-[22px] w-[22px]" strokeWidth={3} />
          ) : (
            <span className="text-[14px] font-bold tabular-nums leading-none text-ktext">{row.total - row.done}</span>
          )}
        </Ring>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-display text-[18px] font-bold leading-tight", done && !open ? "text-kmute" : "text-ktext")}>{row.routine.name}</span>
          <span className="block truncate text-[14px] font-medium leading-tight" style={{ color: row.status === "open" ? memberInk(tone, 55) : "var(--k-mute)" }}>
            {row.note}
          </span>
        </span>
      </button>
      <div className="fold" data-open={open || undefined} inert={!open}>
        <div>
          <StepPath steps={row.steps} tone={tone} quiet={quiet} onStep={onStep} />
        </div>
      </div>
    </section>
  );
}

function StepPath({ steps, tone, quiet, onStep }: { steps: KidStepRow[]; tone: string; quiet: boolean; onStep: (step: KioskStep, state: KidStepRow["state"]) => void }) {
  const now = quiet ? null : (steps.find((s) => s.state === "now")?.step.id ?? null);
  const { host, pill } = useGlide(now);
  return (
    <div ref={host} className="relative pb-2" role="list">
      <span ref={pill} aria-hidden className="glide rounded-2xl" style={{ background: memberTint(tone, 17), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, 42)}` }} />
      {steps.map(({ step, state }, i) => (
        <div key={step.id} role="listitem" data-row={step.id}>
          <button
            type="button"
            data-glide={step.id}
            data-done={state === "done" || undefined}
            data-up={(i > 0 && steps[i - 1].state === "done") || undefined}
            data-down={state === "done" || undefined}
            data-first={i === 0 || undefined}
            data-last={i === steps.length - 1 || undefined}
            disabled={state === "done"}
            onClick={() => onStep(step, state)}
            aria-label={`${step.label}${state === "done" ? ", done" : state === "paused" ? ", paused while grounded" : ""}`}
            className="kid-row kid-path kiosk-tap"
          >
            <Dot done={state === "done"} now={state === "now" && !quiet} tone={tone} />
            <StepPic e={step.icon} className={cn("kid-row__pic transition-opacity duration-700", state === "done" && "opacity-45", state === "paused" && "opacity-40 saturate-50")} />
            <span
              className={cn(
                "kid-row__label min-w-0 flex-1",
                state === "now" ? "font-bold text-ktext" : "font-semibold",
                state === "done" && "text-kmute line-through decoration-2",
                state === "next" && "text-ktext/85",
                state === "paused" && "text-kmute",
              )}
            >
              {step.label}
            </span>
            {state === "paused" && (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-[13px] font-bold text-kwarn">
                <Lock className="h-3.5 w-3.5" /> Paused
              </span>
            )}
          </button>
        </div>
      ))}
    </div>
  );
}

function Dot({ done, now = false, tone }: { done: boolean; now?: boolean; tone: string }) {
  return (
    <span
      className={cn("kid-dot", now && "kid-dot--now")}
      style={done ? { background: tone, color: onColor(tone), boxShadow: "none" } : now ? { boxShadow: `inset 0 0 0 3px ${tone}` } : undefined}
    >
      {done && <DrawCheck className="h-[17px] w-[17px]" strokeWidth={3.4} />}
    </span>
  );
}
