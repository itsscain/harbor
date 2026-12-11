import Link from "next/link";
import { ChevronRight, UserRound } from "lucide-react";
import { HarborScene } from "@/components/brand/illustrations";
import { AddChildForm } from "./kids/AddChildSheet";

/** The brand-new, empty-household moment: a warm hero + the add-child form inline. */
export function FirstRunWelcome({ defaultColor }: { defaultColor: string }) {
  return (
    <div className="animate-enter">
      <div className="relative mb-6 flex flex-col items-center px-4 pt-6 text-center">
        <span className="absolute inset-x-0 top-0 mx-auto h-44 w-44 beacon-ring" aria-hidden />
        <HarborScene className="relative h-28 w-auto text-fg" />
        <h1 className="relative mt-5 text-display text-fg">Welcome aboard.</h1>
        <p className="relative mt-2 max-w-md text-fg-muted">
          Harbor keeps your family&apos;s days calm and predictable. Start by adding a child — they get their own color, face and routines on the
          wall.
        </p>
      </div>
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
