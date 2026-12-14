import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RELEASES } from "@/lib/whats-new";

/** What's new: every change a family would notice, newest first, each with the way to see how it
 *  works or where to switch it. */
export function WhatsNew() {
  return (
    <div className="space-y-7 pb-8">
      {RELEASES.map((r, n) => (
        <section key={r.id} className="animate-enter" style={{ animationDelay: `${Math.min(n, 5) * 50}ms` }}>
          <p className="text-eyebrow mb-1 text-accent">{r.when}</p>
          <h2 className="text-title text-fg">{r.headline}</h2>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {r.items.map((item) => {
              const href = item.guide ? `/app/help?open=${item.guide}` : item.href;
              return (
                <li key={item.title} className="px-4 py-3.5">
                  <p className="text-[16px] font-semibold leading-snug text-fg">{item.title}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-fg-muted">{item.body}</p>
                  {href && (
                    <Link href={href} className="tap -ml-2 mt-1.5 inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-accent">
                      {item.guide ? "How it works" : (item.hrefLabel ?? "Open")}
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
