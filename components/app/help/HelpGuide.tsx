"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Search, X } from "lucide-react";
import { HELP_GROUPS, HELP_TOPICS, searchHelp, type HelpTopic } from "@/lib/help";
import { EmptyMark } from "@/components/ui/EmptyState";
import { cn } from "@/lib/cn";

/** A guide's words, with the app's own button names (written *like this*) in bold. */
export function HelpWords({ text }: { text: string }) {
  const parts = text.split("*");
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-fg">
            {p}
          </strong>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** The how-to guide: every thing a family does, answered in a few steps that name the real
 *  buttons, with one button that goes there. Search it, or browse by part of the house. One
 *  answer is open at a time, so the page never becomes a wall of text. */
export function HelpGuide({ open: openFirst = null }: { open?: string | null }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(openFirst && HELP_TOPICS.some((t) => t.id === openFirst) ? openFirst : null);
  const query = q.trim();
  const found = query ? searchHelp(query) : null;

  // Arriving from More's search ("How do I…"): bring the answer into view.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current || !openFirst) return;
    arrived.current = true;
    const el = document.getElementById(`help-${openFirst}`);
    if (el) window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 260);
  }, [openFirst]);

  const toggle = (id: string) => setOpen((was) => (was === id ? null : id));

  return (
    <div className="pb-8">
      <label className="relative mb-5 block">
        <span className="sr-only">Search the guides</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-subtle" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="What do you want to do?"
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
        found.length > 0 ? (
          <Topics key={query} topics={found} open={open} onToggle={toggle} />
        ) : (
          <div className="row-settle flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface px-5 py-8 text-center">
            <EmptyMark icon={Search} />
            <p className="mt-3 font-semibold text-fg">No guide for that yet</p>
            <p className="mt-1 max-w-xs text-sm text-fg-muted">Try one plain word, like &ldquo;stars&rdquo;, &ldquo;bedtime&rdquo; or &ldquo;calendar&rdquo;.</p>
          </div>
        )
      ) : (
        <div className="space-y-6">
          {HELP_GROUPS.map((g) => {
            const topics = HELP_TOPICS.filter((t) => t.group === g.key);
            if (topics.length === 0) return null;
            return (
              <section key={g.key}>
                <h2 className="mb-2 px-1 text-sm font-semibold text-fg-muted">{g.heading}</h2>
                <Topics topics={topics} open={open} onToggle={toggle} />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Topics({ topics, open, onToggle }: { topics: HelpTopic[]; open: string | null; onToggle: (id: string) => void }) {
  return (
    <ul className="row-settle divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {topics.map((t) => (
        <Topic key={t.id} topic={t} open={open === t.id} onToggle={() => onToggle(t.id)} />
      ))}
    </ul>
  );
}

function Topic({ topic: t, open, onToggle }: { topic: HelpTopic; open: boolean; onToggle: () => void }) {
  const Icon = t.icon;
  return (
    <li id={`help-${t.id}`} className={cn("transition-colors duration-300", open && "bg-surface-2/40")}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`help-${t.id}-a`} className="flex min-h-[3.75rem] w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2">
        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors duration-300", open ? "bg-accent/15 text-accent" : "bg-surface-2 text-accent")}>
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1 text-[16px] font-semibold leading-snug text-fg">{t.title}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-subtle transition-transform duration-300", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div id={`help-${t.id}-a`} className="row-settle px-4 pb-4 pt-1">
          <ol className="space-y-2.5">
            {t.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-fg-muted">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-[13px] font-bold tabular-nums text-accent" aria-hidden>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <HelpWords text={s} />
                </span>
              </li>
            ))}
          </ol>
          {t.note && (
            <p className="mt-3 rounded-xl bg-surface-2/70 px-3.5 py-2.5 text-sm leading-relaxed text-fg-muted">
              <HelpWords text={t.note} />
            </p>
          )}
          {t.go && (
            <Link href={t.go.href} className="tap mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-semibold text-accent-fg transition hover:brightness-110">
              {t.go.label}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </div>
      )}
    </li>
  );
}
