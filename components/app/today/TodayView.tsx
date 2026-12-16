import Link from "next/link";
import { CalendarPlus, ChevronRight } from "lucide-react";
import type { AgendaItem, TodayModel } from "@/lib/today";
import { DAILY_TOOLS } from "@/lib/app-nav";
import { NeedsYou } from "./NeedsYou";
import { KidsNow } from "./KidNow";
import { GrownupNow } from "./GrownupNow";
import { TodayStatus } from "./TodayStatus";
import { SetupCard } from "./SetupCard";
import { NewsNote } from "./NewsNote";
import { QuickAddButton } from "@/components/app/quick/QuickAddButton";
import { Pic } from "@/components/ui/Pic";
import { cn } from "@/lib/cn";

/** Today — the action center, short enough to take in without scrolling much. In order: the
 *  state of the house (two chips) and the everyday tools one tap away; what needs me; everyone
 *  right now (a row each, with stars / note / calm / grounding under the row you tap); and what's
 *  on today and tonight. */
export function TodayView({ m }: { m: TodayModel }) {
  const kidChips = m.kids.map((k) => ({ id: k.id, name: k.name, avatar: k.avatar, photo_url: k.photo_url, color: k.color }));
  return (
    <div className="animate-enter">
      <header className="mb-3.5">
        <p className="text-sm font-medium text-fg-muted">{m.dateLabel}</p>
        <h1 className="text-display text-fg">{m.greeting}</h1>
      </header>

      <TodayStatus mode={m.houseMode} daysOff={m.daysOff} kids={kidChips} todayKey={m.todayKey} />
      <Shortcuts groceries={m.shortcuts?.groceries ?? null} dinner={m.dinner?.title ?? null} />

      {/* A family still setting up gets the guide; everyone else, once, what's new. */}
      {m.setup.show ? <SetupCard steps={m.setup.steps} /> : <NewsNote />}

      <Section title="Needs you" count={m.needs.length} id="needs-you">
        <NeedsYou items={m.needs} />
      </Section>

      {m.kids.length > 0 && (
        <Section title="Kids">
          <KidsNow kids={m.kids} slipKit={m.slipRules ? { rules: m.slipRules, coach: m.slipCoach === true, plan: m.plan } : undefined} />
        </Section>
      )}

      {m.grownups.length > 0 && (
        <Section title="Grown-ups">
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {m.grownups.map((g) => (
              <GrownupNow key={g.id} person={g} row />
            ))}
          </div>
        </Section>
      )}

      <Section title="Today & tonight">
        <Agenda today={m.today} tomorrow={m.tomorrow} dinner={m.dinner} />
      </Section>

    </div>
  );
}

/** The everyday tools (the wall's own tabs), one tap from the moment the app opens. */
function Shortcuts({ groceries, dinner }: { groceries: number | null; dinner: string | null }) {
  const says: Record<string, string | null> = {
    "/app/lists": groceries == null ? null : groceries === 0 ? "All got" : `${groceries} to get`,
    "/app/meals": dinner ?? "Plan dinner",
  };
  return (
    <nav aria-label="Everyday tools" className="mb-5 mt-3 grid grid-cols-4 gap-2">
      {DAILY_TOOLS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="tap flex min-h-[4.75rem] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-surface px-1.5 py-2 text-center transition hover:bg-surface-2 active:scale-[0.97]">
          <Icon className="h-[22px] w-[22px] text-accent" aria-hidden />
          <span className="text-[13px] font-semibold leading-none text-fg">{label}</span>
          {says[href] && <span className="line-clamp-2 w-full text-[12px] leading-[1.15] text-fg-muted">{says[href]}</span>}
        </Link>
      ))}
    </nav>
  );
}

function Section({ title, count, id, children }: { title: string; count?: number; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-7 scroll-mt-20">
      <h2 className="text-eyebrow mb-2.5 flex items-center gap-2 text-fg-muted">
        {title}
        {!!count && (
          <span className="min-w-5 rounded-full bg-beacon px-1.5 text-center text-[12px] font-extrabold leading-5 text-[#3a2a06]">{count}</span>
        )}
      </h2>
      {children}
    </section>
  );
}

function Agenda({
  today,
  tomorrow,
  dinner,
}: {
  today: AgendaItem[];
  tomorrow: AgendaItem[];
  dinner: { title: string; emoji: string | null } | null;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      {today.length === 0 ? (
        <p className="px-4 py-3.5 text-[15px] text-fg-muted">Nothing on the calendar today.</p>
      ) : (
        today.map((e, i) => <AgendaRow key={e.id} e={e} first={i === 0} />)
      )}
      <Link href="/app/meals" className="tap flex min-h-12 items-center gap-3 border-t border-line px-4 py-2.5 transition hover:bg-surface-2">
        <span className="w-16 shrink-0 text-sm font-semibold text-fg-muted">Dinner</span>
        <span className="flex min-w-0 flex-1 items-center gap-2 text-[15px] text-fg">
          {dinner?.emoji && <Pic e={dinner.emoji} className="h-[22px] w-[22px]" />}
          <span className="min-w-0 truncate">{dinner ? dinner.title : <span className="text-fg-muted">Not planned yet</span>}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
      </Link>
      {tomorrow.length > 0 && (
        <>
          <p className="text-eyebrow border-t border-line px-4 pb-1 pt-3 text-fg-subtle">Tomorrow</p>
          {tomorrow.map((e, i) => (
            <AgendaRow key={e.id} e={e} first={i === 0} />
          ))}
        </>
      )}
      <div className="flex items-center justify-between gap-2 border-t border-line px-2 py-1.5">
        <QuickAddButton kind="event" size="sm" variant="ghost">
          <CalendarPlus className="h-4 w-4" /> Add event
        </QuickAddButton>
        <Link href="/app/calendar" className="flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-accent transition hover:bg-surface-2">
          Full calendar
        </Link>
      </div>
    </div>
  );
}

function AgendaRow({ e, first }: { e: AgendaItem; first?: boolean }) {
  return (
    <Link
      href="/app/plan"
      className={cn(
        "tap flex min-h-12 items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2",
        !first && "border-t border-line",
        e.past && "opacity-55",
      )}
    >
      <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-fg-muted">{e.time}</span>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: e.color ?? "var(--c-accent)" }} aria-hidden />
      {e.emoji && <Pic e={e.emoji} className="h-[22px] w-[22px]" />}
      <span className="min-w-0 flex-1 truncate text-[15px] text-fg">{e.title}</span>
    </Link>
  );
}
