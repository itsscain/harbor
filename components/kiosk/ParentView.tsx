"use client";

import { useMemo, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, CheckCheck, ClipboardCheck, Heart, House, Leaf } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskChore, KioskStep } from "@/lib/kiosk/types";
import { serviceDay, tzOf } from "@/lib/kiosk/time";
import { formatClock, runsToday } from "@/lib/kiosk/calendar";
import { choresFor, claimableFor } from "@/lib/kiosk/choreDay";
import { childColor, memberTint, onColor } from "@/lib/kiosk/colors";
import { feedback } from "@/lib/kiosk/feedback";
import { dayKeyInTz, formatInTz, minutesIntoDayInTz } from "@/lib/tz";
import { eventInvolves, firstName, memberMap, personToMember, toMembers } from "@/lib/members";
import { KCard, KEmpty, KSectionHeader } from "./ui";
import { MemberAvatar } from "./Member";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { CheckDot } from "./fx/CheckDot";
import { useSoftChecks } from "./fx/useSoftChecks";
import { AgendaRow, AllDayChip, buildAgenda } from "./wall/TodayView";
import { useNow } from "./wall/useNow";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;
type Item = { step: KioskStep } | { chore: KioskChore };

/** A grown-up's own day on the wall: their routine and chores on one side, their plans on the
 *  other. Calm and dignified — no stars, no points; the kids just see it getting done. */
export function ParentView({ kiosk, personId, onHome }: { kiosk: Kiosk; personId: string; onHome: () => void }) {
  const { state } = kiosk;
  const now = useNow();
  const person = state?.snapshot.people?.find((p) => p.id === personId) ?? null;
  const soft = useSoftChecks<Item>((_, item) => {
    if ("step" in item) kiosk.completePersonStep(personId, item.step);
    else kiosk.markChore(personId, item.chore);
  });

  const tz = state ? tzOf(state) : "America/New_York";
  const snap = state?.snapshot ?? null;
  const todayKey = dayKeyInTz(now, tz);
  const nowMin = minutesIntoDayInTz(now, tz);
  const agenda = useMemo(() => {
    if (!snap) return { allDay: [], timed: [] };
    const members = toMembers(snap);
    const a = buildAgenda(snap.events ?? [], todayKey, tz, nowMin, members, memberMap(members));
    const mine = (it: (typeof a.timed)[number]) => eventInvolves(it.e, it.who, personId);
    return { allDay: a.allDay.filter(mine), timed: a.timed.filter(mine) };
  }, [snap, todayKey, tz, nowMin, personId]);

  if (!state || !person) return null;

  const me = personToMember(person);
  const color = me.color;
  const ink = onColor(color);
  // The family's service day: what completePersonStep writes under.
  const today = serviceDay(state);
  const saved = state.personProgress?.[person.id]?.date === today ? state.personProgress![person.id].completed : [];
  const isDone = (id: string) => saved.includes(id) || soft.pending.has(id);

  const routines = state.snapshot.routines
    .filter((r) => r.person_id === person.id && r.active && runsToday(r.days_of_week, tz))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => ({ r, steps: state.snapshot.steps.filter((s) => s.routine_id === r.id).sort((a, b) => a.order_index - b.order_index) }))
    .filter((x) => x.steps.length > 0);
  const chores = choresFor(state, person.id);
  const anyone = claimableFor(state, person.id);
  const total = routines.reduce((n, x) => n + x.steps.length, 0) + chores.length;
  const done = routines.reduce((n, x) => n + x.steps.filter((s) => isDone(s.id)).length, 0) + chores.filter((c) => isDone(c.id)).length;

  const tick = (id: string, item: Item) => {
    if (isDone(id)) return;
    feedback("select");
    soft.check(id, item);
  };
  const row = (id: string, icon: string | null | undefined, label: string, item: Item, i: number) => (
    <Row key={id} icon={icon} label={label} done={isDone(id)} undo={soft.pending.has(id) ? () => soft.undo(id) : null} color={color} ink={ink} i={i} onCheck={() => tick(id, item)} />
  );

  return (
    <div className="flex h-dvh flex-col gap-4 overflow-hidden px-5 pb-5 pt-4 text-ktext">
      <header className="flex min-h-[60px] items-center gap-4">
        <Pressable haptics onClick={onHome} className="inline-flex h-12 items-center gap-2.5 rounded-full bg-kpanel px-5 text-[17px] font-bold text-ktext shadow-k ring-1 ring-kline/50">
          <House className="h-5 w-5" /> Home
        </Pressable>
        <MemberAvatar member={me} size={60} progress={total ? done / total : 0} />
        <div className="min-w-0">
          <h1 className="truncate font-display text-[30px] font-extrabold leading-none tracking-tight">{firstName(person.name)}</h1>
          <p className="mt-1.5 text-[16px] font-medium leading-none text-kmute">
            {formatInTz(now, tz, { weekday: "long", month: "long", day: "numeric" })}
            {total > 0 && <span className="tabular-nums">{done === total ? " · All done" : ` · ${done} of ${total} done`}</span>}
          </p>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,55fr)_minmax(0,45fr)] gap-4 portrait:grid-cols-1 portrait:grid-rows-2">
        <KCard className="tide-in flex min-h-0 flex-col rounded-[24px]">
          <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4">
            {total === 0 && anyone.length === 0 && <KEmpty icon={Leaf} title="Nothing on your list today" hint="Add a routine or a chore for yourself in the Harbor app." className="h-full" />}
            {routines.map(({ r, steps }, n) => (
              <Group
                key={r.id}
                title={r.name}
                right={
                  r.together ? (
                    <Together name={state.snapshot.children.find((c) => c.id === r.with_child_id)} />
                  ) : r.start_time ? (
                    <span className="text-[15px] font-semibold tabular-nums text-kmute">
                      {formatClock(r.start_time)}
                      {r.end_time ? ` – ${formatClock(r.end_time)}` : ""}
                    </span>
                  ) : null
                }
              >
                {steps.map((s, i) => row(s.id, s.icon, s.label, { step: s }, n * 3 + i + 1))}
              </Group>
            ))}
            {chores.length > 0 && (
              <Group title="Chores" icon={ClipboardCheck}>
                {chores.map((c, i) => row(c.id, c.icon, c.title, { chore: c }, routines.length * 3 + i + 1))}
              </Group>
            )}
            {anyone.length > 0 && (
              <Group title="Anyone can do" icon={CheckCheck}>
                {anyone.map((c, i) => row(c.id, c.icon, c.title, { chore: c }, routines.length * 3 + chores.length + i + 1))}
              </Group>
            )}
          </div>
        </KCard>

        <KCard className="tide-in flex min-h-0 flex-col rounded-[24px]" style={{ "--i": 2 } as CSSProperties}>
          <div className="px-5 pb-2 pt-4">
            <KSectionHeader title="Your plans" icon={CalendarDays} className="min-h-11" />
            {agenda.allDay.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {agenda.allDay.map((it) => (
                  <AllDayChip key={it.o.key} item={it} />
                ))}
              </div>
            )}
          </div>
          <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            {agenda.timed.length ? (
              <ol className="space-y-1">
                {agenda.timed.map((it, i) => (
                  <AgendaRow key={it.o.key} item={it} phase={it.phase} tz={tz} nowMin={nowMin} i={i + 2} />
                ))}
              </ol>
            ) : (
              agenda.allDay.length === 0 && <KEmpty icon={CalendarDays} title="A clear day" hint="Your events show up here." className="h-full" />
            )}
          </div>
        </KCard>
      </div>
    </div>
  );
}

function Group({ title, icon, right, children }: { title: string; icon?: typeof House; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-5 last:mb-0">
      <KSectionHeader title={title} icon={icon} right={right} className="mb-1 min-h-11 px-2" />
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

function Together({ name }: { name?: { name: string; color?: string | null; id: string } }) {
  const c = name ? childColor(name) : "var(--k-water)";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-bold text-ktext" style={{ background: memberTint(c, 18) }}>
      <Heart className="h-4 w-4 fill-current" style={{ color: c }} />
      {name ? `With ${firstName(name.name)}` : "Together"}
    </span>
  );
}

/** One thing to do. Ticking it can be taken back for a few seconds. */
function Row({ icon, label, done, undo, color, ink, i, onCheck }: { icon: string | null | undefined; label: string; done: boolean; undo: (() => void) | null; color: string; ink: string; i: number; onCheck: () => void }) {
  return (
    <div className="tide-in flex items-center gap-2" style={{ "--i": Math.min(i, 10) } as CSSProperties}>
      <Pressable haptics disabled={done} onClick={onCheck} aria-pressed={done} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-4 rounded-[18px] px-3 text-left disabled:opacity-100">
        <CheckDot on={done} color={color} ink={ink} size={32} />
        {icon && <StepPic e={icon} className={cn("h-8 w-8 text-[26px] transition-opacity duration-700", done && "opacity-40")} />}
        <span className="min-w-0 text-[20px] font-semibold leading-snug">
          <span className={cn("strike", done ? "text-kmute" : "text-ktext")} data-on={done || undefined}>
            {label}
          </span>
        </span>
      </Pressable>
      {undo && (
        <button type="button" onClick={undo} className="tide-fade kiosk-tap shrink-0 rounded-full bg-kraise px-5 text-[16px] font-bold text-ktext">
          Undo
        </button>
      )}
    </div>
  );
}
