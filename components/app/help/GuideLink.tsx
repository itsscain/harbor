import Link from "next/link";
import { BookOpen } from "lucide-react";

/** "How it works" beside a page's title: straight to the guide for that page (lib/help.ts), for
 *  the pages where the first visit raises a question (connecting a wall, bringing in a calendar). */
export function GuideLink({ guide, label = "How it works" }: { guide: string; label?: string }) {
  return (
    <Link
      href={`/app/help?open=${guide}`}
      className="tap inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold text-fg-muted transition hover:bg-surface-2 hover:text-fg"
    >
      <BookOpen className="h-4 w-4 text-accent" aria-hidden /> {label}
    </Link>
  );
}
