import Link from "next/link";
import { ArrowRight, BookOpen, Check, X } from "lucide-react";
import { dismissOnboarding } from "@/app/app/(parent)/hub-actions";
import { cn } from "@/lib/cn";

export type SetupStep = {
  label: string;
  /** Why it's worth doing, in a line. */
  hint: string;
  /** What the button says ("Set the PIN"). */
  cta?: string;
  done: boolean;
  href: string;
  /** A how-to in lib/help.ts for anyone who'd like to see the steps first. */
  guide?: string;
};

/** Getting started: where a new family is, the ONE next step with why it matters and a button
 *  that goes there, and what comes after. Done steps tick themselves as the family uses the app. */
export function SetupCard({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const later = steps.filter((s) => !s.done && s !== next);
  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-accent/30 bg-accent/[0.06]" aria-label="Getting started">
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5">
        <div className="min-w-0">
          <p className="text-eyebrow text-accent">Getting started</p>
          <p className="mt-1.5 text-sm font-medium text-fg-muted">
            {done} of {steps.length} done
          </p>
        </div>
        <form action={dismissOnboarding}>
          <button type="submit" aria-label="Hide getting started" className="-mr-2 -mt-1.5 grid h-11 w-11 place-items-center rounded-full text-fg-muted transition hover:bg-surface-2 hover:text-fg">
            <X className="h-5 w-5" />
          </button>
        </form>
      </div>

      {/* One mark per step, so "3 of 5" is something you can see. */}
      <ol className="mt-2.5 flex gap-1.5 px-4" aria-hidden>
        {steps.map((s) => (
          <li key={s.label} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", s.done ? "bg-accent" : "bg-surface-2")} />
        ))}
      </ol>

      {next && (
        <div className="px-4 pb-4 pt-3.5">
          <p className="text-[17px] font-semibold leading-snug text-fg">{next.label}</p>
          <p className="mt-0.5 text-[15px] leading-snug text-fg-muted">{next.hint}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2">
            <Link href={next.href} className="tap inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-semibold text-accent-fg transition hover:brightness-110">
              {next.cta ?? "Do this next"}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            {next.guide && (
              <Link href={`/app/help?open=${next.guide}`} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[15px] font-semibold text-accent">
                <BookOpen className="h-4 w-4" aria-hidden /> Show me how
              </Link>
            )}
          </div>
        </div>
      )}

      {(later.length > 0 || done > 0) && (
        <ul className="divide-y divide-line/70 border-t border-line/70 bg-surface/50">
          {later.map((s) => (
            <li key={s.label}>
              <Link href={s.href} className="flex min-h-11 items-center gap-3 px-4 py-2 text-[15px] text-fg transition hover:bg-surface-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-line-strong" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="sr-only">Then: </span>
                  {s.label}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
              </Link>
            </li>
          ))}
          {steps
            .filter((s) => s.done)
            .map((s) => (
              <li key={s.label} className="flex min-h-10 items-center gap-3 px-4 py-1.5 text-[15px] text-fg-muted">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-good text-white" aria-hidden>
                  <Check className="h-3 w-3" strokeWidth={3.5} />
                </span>
                <span className="min-w-0 flex-1">
                  {s.label}
                  <span className="sr-only"> (done)</span>
                </span>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
