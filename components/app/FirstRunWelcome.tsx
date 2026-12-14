import Link from "next/link";
import { ChevronRight, ListChecks, Tablet, UserRound, Users } from "lucide-react";
import { HarborScene } from "@/components/brand/illustrations";
import { AddChildForm } from "./kids/AddChildSheet";

const HOW = [
  { icon: Users, title: "Add your family", line: "A color and a face for everyone." },
  { icon: ListChecks, title: "Give them routines", line: "Start from a ready-made one." },
  { icon: Tablet, title: "Put it on the wall", line: "A tablet in the kitchen shows it all." },
];

/** The brand-new, empty-household moment: a warm hero, the three things there are to do, and the
 *  first of them (add a child) right here. */
export function FirstRunWelcome({ defaultColor }: { defaultColor: string }) {
  return (
    <div className="animate-enter">
      <div className="relative mb-6 flex flex-col items-center px-4 pt-6 text-center">
        <span className="absolute inset-x-0 top-0 mx-auto h-44 w-44 beacon-ring" aria-hidden />
        <HarborScene className="relative h-28 w-auto text-fg" />
        <h1 className="relative mt-5 text-display text-fg">Welcome aboard.</h1>
        <p className="relative mt-2 max-w-md text-fg-muted">
          Harbor keeps your family&apos;s days calm and predictable. It takes three steps, and the first one is right here.
        </p>
      </div>
      <ol className="mx-auto mb-5 grid max-w-lg grid-cols-3 gap-2">
        {HOW.map((h, i) => (
          <li key={h.title} className={i === 0 ? "rounded-2xl border border-accent/40 bg-accent/[0.07] p-3" : "rounded-2xl border border-line bg-surface p-3"}>
            <span className="flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-[13px] font-bold tabular-nums text-accent" aria-hidden>
                {i + 1}
              </span>
              <h.icon className="h-[18px] w-[18px] text-accent" aria-hidden />
            </span>
            <span className="mt-2 block text-[14px] font-semibold leading-tight text-fg">{h.title}</span>
            <span className="mt-1 block text-[13px] leading-snug text-fg-muted">{h.line}</span>
          </li>
        ))}
      </ol>
      <section className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-5 shadow-card">
        <h2 className="mb-4 text-title text-fg">Add your first child</h2>
        <AddChildForm nextColor={defaultColor} autoFocus={false} />
      </section>
      {/* Harbor isn't only for kids: a grandparent's pills and meals, or a grown-up's own routine. */}
      <Link href="/app/family" className="tap mx-auto mt-4 flex max-w-lg items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-left transition hover:bg-surface-2">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent">
          <UserRound className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">Setting it up for a grown-up?</span>
          <span className="block text-sm text-fg-muted">A grandparent, a parent, or yourself — add them instead.</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
      </Link>
    </div>
  );
}
