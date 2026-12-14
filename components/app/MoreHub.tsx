"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, ChevronRight, Search, X } from "lucide-react";
import { MORE_GROUPS, type NavItem } from "@/lib/app-nav";
import { searchHelp } from "@/lib/help";

/** More — everything that isn't a tab, findable in a second. A search box that looks through
 *  every destination (by its name, what it's for, and the words a parent would type: "PIN",
 *  "groceries", "bedtime"), the everyday tools as four tiles (the same four as on Today), then
 *  the rest in short groups of rows. */
export function MoreHub({ unread = 0 }: { unread?: number }) {
  // (Read here, not passed in: the list carries icon components, which a server page can't hand
  // to a client one.)
  const groups = MORE_GROUPS;
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const all = groups.flatMap((g) => g.items);
  const found = query
    ? all
        .map((i) => ({ i, at: rank(i, query) }))
        .filter((x) => x.at > 0)
        .sort((a, b) => b.at - a.at)
        .map((x) => x.i)
    : null;
  // "How do I ground a kid?" is a question, not a place: the guides answer it.
  const guides = query.length > 1 ? searchHelp(query, 4) : [];
  const [daily, ...rest] = groups;

  return (
    <div>
      <label className="relative mb-5 block">
        <span className="sr-only">Find anything in Harbor</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-subtle" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find anything"
          autoComplete="off"
          enterKeyHint="search"
          className="min-h-12 w-full rounded-2xl border border-line bg-surface pl-12 pr-11 text-[16px] text-fg outline-none transition placeholder:text-fg-subtle focus:border-accent/60 focus:ring-2 focus:ring-accent/20 [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button type="button" onClick={() => setQ("")} aria-label="Clear" className="tap absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-fg-muted transition hover:bg-surface-2">
            <X className="h-4 w-4" />
          </button>
        )}
      </label>

      {found ? (
        found.length > 0 || guides.length > 0 ? (
          <div key={query} className="space-y-5">
            {found.length > 0 && <Rows items={found} unread={unread} />}
            {guides.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-sm font-semibold text-fg-muted">How to</h2>
                <ul className="row-settle divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                  {guides.map((g) => (
                    <li key={g.id}>
                      <Link href={`/app/help?open=${g.id}`} className="flex min-h-[3.25rem] items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2">
                        <BookOpen className="h-5 w-5 shrink-0 text-accent" aria-hidden />
                        <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug text-fg">{g.title}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        ) : (
          <p className="row-settle rounded-2xl border border-dashed border-line bg-surface px-4 py-5 text-[15px] text-fg-muted">Nothing called that. Try a plain word, like &ldquo;stars&rdquo; or &ldquo;calendar&rdquo;.</p>
        )
      ) : (
        <div className="space-y-6">
          <section aria-label={daily.heading}>
            <ul className="grid grid-cols-2 gap-2.5">
              {daily.items.map(({ href, label, desc, icon: Icon }) => (
                <li key={href}>
                  <Link href={href} className="tap flex h-full min-h-[5.5rem] flex-col gap-1.5 rounded-2xl border border-line bg-surface p-3.5 transition hover:bg-surface-2 active:scale-[0.98]">
                    <span className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-[16px] font-semibold text-fg">{label}</span>
                    </span>
                    <span className="line-clamp-2 text-[13px] leading-snug text-fg-muted">{desc}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          {rest
            .filter((g) => g.items.length > 0)
            .map((g) => (
              <section key={g.heading}>
                <h2 className="mb-2 px-1 text-sm font-semibold text-fg-muted">{g.heading}</h2>
                <Rows items={g.items} unread={unread} />
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

/** How well a destination answers what was typed. Words are matched from their START ("pin"
 *  finds the wall PIN and pinned notes, not "shopping"): its name first, then the exact words a
 *  parent would type for it, then anything in what it's for. */
function rank(i: NavItem, q: string): number {
  const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const label = i.label.toLowerCase();
  if (label.startsWith(q)) return 5;
  if (words(label).some((w) => w.startsWith(q))) return 4;
  const find = words(i.find ?? "");
  if (find.includes(q)) return 3;
  if (find.some((w) => w.startsWith(q)) || words(i.desc).some((w) => w.startsWith(q))) return 2;
  // Several words typed ("time zone"): every one of them has to be there.
  const all = [...words(label), ...find, ...words(i.desc)];
  const typed = words(q);
  return typed.length > 1 && typed.every((t) => all.some((w) => w.startsWith(t))) ? 1 : 0;
}

function Rows({ items, unread }: { items: NavItem[]; unread: number }) {
  return (
    <ul className="row-settle divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {items.map(({ href, label, desc, icon: Icon }) => (
        <li key={href}>
          <Link href={href} className="flex min-h-[3.75rem] items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-fg">{label}</span>
              <span className="line-clamp-2 text-sm leading-snug text-fg-muted">{desc}</span>
            </span>
            {href === "/app/notifications" && unread > 0 && (
              <span className="min-w-6 shrink-0 rounded-full bg-beacon px-1.5 text-center text-xs font-extrabold leading-6 text-[#3a2a06]">{unread > 99 ? "99+" : unread}</span>
            )}
            <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
