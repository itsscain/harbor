"use client";

import { useMemo, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, Check, CheckCheck, ClipboardCheck, Heart, House, Leaf } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskChore, KioskStep } from "@/lib/kiosk/types";
import { tzOf } from "@/lib/kiosk/time";
import { formatClock } from "@/lib/kiosk/calendar";
import { personDay, type DayGroup, type DayItem } from "@/lib/kiosk/personDay";
import { childColor, memberInk, memberTint, onColor } from "@/lib/kiosk/colors";
import { feedback } from "@/lib/kiosk/feedback";
import { dayKeyInTz, formatInTz, formatTimeInTz, minutesIntoDayInTz } from "@/lib/tz";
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
import { HoldButton } from "./fx/HoldButton";
import { holdToCheckOn } from "@/lib/late";

type Kiosk = ReturnType<typeof useKiosk>;
type Item = { step: KioskStep } | { chore: KioskChore };

const partOfDay = (min: number) => (min < 12 * 60 ? "morning" : min < 17 * 60 ? "afternoon" : min < 21 * 60 ? "evening" : "night");

/** A grown-up's own day on the wall. On top, the ONE thing that's next, with one button. Under
 *  it, everything that's theirs today — and each thing that's done says when it was done, so
 *  nobody has to wonder "did I already do that?". Their plans sit alongside. Calm and dignified:
 *  no stars, no points.
 *
 *  `easy` (the person's "Larger, simpler screen" setting) makes everything bigger and drops the
 *  extras — for a grandparent, or anyone who wants less on the screen. `embedded` is the same
 *  page as the wall's home, when the household is one grown-up. */
export function ParentView({ kiosk, personId, onHome, embedded = false, footer }: { kiosk: Kiosk; personId: string; onHome: () => void; embedded?: boolean; footer?: ReactNode }) {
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
  const easy = (person.settings as Record<string, unknown> | null)?.easy === true;
  // Their record matters and there are kids about: their own steps take a press and hold.
  const hold = holdToCheckOn(person, state.snapshot.children.length);
  const day = personDay(state, person.id, now);
  // What's been tapped but can still be taken back counts as done on the screen.
  const isDone = (i: DayItem) => i.done || soft.pending.has(i.id);
  const items = day.groups.flatMap((g) => g.items);
  const done = items.filter(isDone).length;
  const total = items.length;
  // The next thing: the first one not done or tapped (the same order the engine uses).
  const upNext = (() => {
    for (const phase of ["now", "late", "any", "later"] as const) {
      const group = day.groups.find((g) => g.phase === phase && g.items.some((i) => !isDone(i)));
      if (group) return { group, item: group.items.find((i) => !isDone(i))! };
    }
    return null;
  })();
  const justDid = items.filter((i) => soft.pending.has(i.id)).pop() ?? null;
  const clock = (iso: string | null) => (iso ? formatTimeInTz(Date.parse(iso), tz) : null);
  const asItem = (i: DayItem): Item => (i.step ? { step: i.step } : { chore: i.chore! });

  const tick = (i: DayItem) => {
    if (isDone(i)) return;
    feedback("step-complete");
    soft.check(i.id, asItem(i));
  };
  const choreTick = (c: KioskChore) => {
    if (soft.pending.has(c.id)) return;
    feedback("select");
    soft.check(c.id, { chore: c });
  };

  const hello = nowMin < 12 * 60 ? "Good morning" : nowMin < 17 * 60 ? "Good afternoon" : "Good evening";
  const today = easy
    ? `${formatInTz(now, tz, { weekday: "long" })} ${partOfDay(nowMin)}, ${formatInTz(now, tz, { month: "long", day: "numeric" })}`
    : formatInTz(now, tz, { weekday: "long", month: "long", day: "numeric" });
  const count = total > 0 ? (done === total ? "All done" : `${done} of ${total} done`) : null;

  return (
    <div className={cn("pday flex flex-col gap-4 overflow-hidden px-5 pb-5 text-ktext", embedded ? "h-full pt-1" : "h-dvh pt-4")} data-easy={easy || undefined} style={{ "--tone": color, "--tone-ink": memberInk(color), "--on-tone": ink } as CSSProperties}>
      <header className="flex min-h-[60px] shrink-0 items-center gap-4">
        {!embedded && (
          <Pressable haptics onClick={onHome} className="inline-flex h-12 items-center gap-2.5 rounded-full bg-kpanel px-5 text-[17px] font-bold text-ktext shadow-k ring-1 ring-kline/50">
            <House className="h-5 w-5" /> Home
          </Pressable>
        )}
        <MemberAvatar member={me} size={easy ? 68 : 60} progress={total ? done / total : 0} />
        <div className="min-w-0">
          <h1 className="pday__name truncate font-display font-extrabold leading-none tracking-tight">{embedded ? `${hello}, ${firstName(person.name)}` : firstName(person.name)}</h1>
          <p className="pday__sub mt-1.5 font-medium leading-none text-kmute">
            {embedded && !easy ? null : today}
            {count && <span className="tabular-nums">{embedded && !easy ? count : ` · ${count}`}</span>}
          </p>
        </div>
      </header>

      {/* Cards on the sky: each is as tall as what's in it (and scrolls inside when that's a lot). */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,56fr)_minmax(0,44fr)] items-start gap-4 portrait:grid-cols-1 portrait:grid-rows-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex max-h-full min-h-0 flex-col gap-4">
          {total > 0 && <NextUp next={upNext} just={justDid} justTime={formatTimeInTz(now, tz)} last={day.last} lastTime={clock(day.last?.at ?? null)} hold={hold} onDone={tick} onUndo={(id) => soft.undo(id)} />}

          <KCard className="tide-in flex min-h-0 flex-[0_1_auto] flex-col rounded-[24px]" style={{ "--i": 1 } as CSSProperties}>
            <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4">
              {total === 0 && day.anyone.length === 0 && <KEmpty icon={Leaf} title="Nothing on your list today" hint="Add a routine or a chore for yourself in the Harbor app." className="h-full" />}
              {day.groups.map((g, n) => (
                <Group key={g.key} title={g.title} icon={g.routine ? undefined : ClipboardCheck} right={<GroupNote group={g} kids={state.snapshot.children} />}>
                  {g.items.map((i, k) => (
                    <Row key={i.id} icon={i.icon} label={i.label} done={isDone(i)} when={soft.pending.has(i.id) ? null : clock(i.at)} undo={soft.pending.has(i.id) ? () => soft.undo(i.id) : null} color={color} ink={ink} easy={easy} i={n * 3 + k + 2} hold={hold && !!i.step} onCheck={() => tick(i)} />
                  ))}
                </Group>
              ))}
              {!easy && day.anyone.length > 0 && (
                <Group title="Anyone can do" icon={CheckCheck}>
                  {day.anyone.map((c, k) => (
                    <Row key={c.id} icon={c.icon} label={c.title} done={soft.pending.has(c.id)} when={null} undo={soft.pending.has(c.id) ? () => soft.undo(c.id) : null} color={color} ink={ink} easy={false} i={items.length + k + 2} onCheck={() => choreTick(c)} />
                  ))}
                </Group>
              )}
            </div>
          </KCard>
        </div>

        <KCard className="tide-in flex max-h-full min-h-0 flex-col rounded-[24px]" style={{ "--i": 2 } as CSSProperties}>
          <div className="px-5 pb-2 pt-4">
            <KSectionHeader title={embedded ? "Today" : "Your plans"} icon={CalendarDays} className="min-h-11" />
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
      {footer}
    </div>
  );
}

/** The one thing that's next, and the one button for it. Right after a tap it says so (with the
 *  time, and a way to take it back) — the answer to "did that count?". */
function NextUp({
  next,
  just,
  justTime,
  last,
  lastTime,
  hold,
  onDone,
  onUndo,
}: {
  next: { item: DayItem; group: DayGroup } | null;
  just: DayItem | null;
  justTime: string;
  last: DayItem | null;
  lastTime: string | null;
  hold: boolean;
  onDone: (i: DayItem) => void;
  onUndo: (id: string) => void;
}) {
  return (
    <section className="pday-next tide-in shrink-0" aria-live="polite">
      {just && (
        <div key={`just:${just.id}`} className="pday-next__just tide-fade">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: "var(--tone)", color: "var(--on-tone)" }}>
            <Check className="h-5 w-5" strokeWidth={3} />
          </span>
          <p className="min-w-0 flex-1 truncate">
            <b>{just.label}</b> · done at {justTime}
          </p>
          <button type="button" onClick={() => onUndo(just.id)} className="kiosk-tap shrink-0 rounded-full bg-kraise px-5 text-[16px] font-bold text-ktext">
            Undo
          </button>
        </div>
      )}
      {next ? (
        <div key={`next:${next.item.id}`} className="pday-next__body tide-fade">
          {next.item.icon && (
            <span className="pday-next__pic">
              <StepPic e={next.item.icon} className="h-[62%] w-[62%] text-[40px]" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="pday-next__eyebrow">
              {next.group.phase === "later" ? "Later" : "Next"} · {next.group.title}
              {next.group.hint && <span data-late={next.group.phase === "late" || undefined}> · {next.group.hint}</span>}
            </p>
            <p className="pday-next__title">{next.item.label}</p>
          </div>
          {hold ? (
            <HoldButton onHold={() => onDone(next.item)} className="pday-next__go" water="color-mix(in srgb, var(--on-tone) 26%, transparent)">
              <Check className="h-6 w-6" strokeWidth={3} /> Done
            </HoldButton>
          ) : (
            <Pressable haptics onClick={() => onDone(next.item)} className="pday-next__go">
              <Check className="h-6 w-6" strokeWidth={3} /> Done
            </Pressable>
          )}
        </div>
      ) : (
        !just && (
          <div className="pday-next__body">
            <span className="pday-next__pic" style={{ background: "color-mix(in srgb, var(--k-good) 16%, transparent)", color: "var(--k-good)" }}>
              <CheckCheck className="h-1/2 w-1/2" strokeWidth={2.4} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="pday-next__title">Everything&apos;s done for today</p>
              {last && lastTime && (
                <p className="pday-next__eyebrow mt-1 normal-case tracking-normal">
                  Last: {last.label}, at {lastTime}
                </p>
              )}
            </div>
          </div>
        )
      )}
    </section>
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

/** Beside a routine's name: who it's with, or when it is. */
function GroupNote({ group, kids }: { group: DayGroup; kids: { id: string; name: string; color?: string | null }[] }) {
  const r = group.routine;
  if (!r) return null;
  if (r.together) return <Together name={kids.find((c) => c.id === r.with_child_id)} />;
  if (!r.start_time) return null;
  return (
    <span className={cn("text-[15px] font-semibold tabular-nums", group.phase === "now" ? "text-kwater" : "text-kmute")}>
      {formatClock(r.start_time)}
      {r.end_time ? ` – ${formatClock(r.end_time)}` : ""}
    </span>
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

/** One thing to do. Done, it says when; just ticked, it can be taken back for a few seconds. */
function Row({
  icon,
  label,
  done,
  when,
  undo,
  color,
  ink,
  easy,
  i,
  hold = false,
  onCheck,
}: {
  icon: string | null | undefined;
  label: string;
  done: boolean;
  /** "8:12 AM" — when it was done, if the wall knows. */
  when: string | null;
  undo: (() => void) | null;
  color: string;
  ink: string;
  easy: boolean;
  i: number;
  /** Not done yet, and this person's steps take a press and hold. */
  hold?: boolean;
  onCheck: () => void;
}) {
  const shape = cn("flex min-w-0 flex-1 items-center gap-4 rounded-[18px] px-3 text-left disabled:opacity-100", easy ? "min-h-[74px]" : "min-h-[60px]");
  const inside = (
    <>
      <CheckDot on={done} color={color} ink={ink} size={easy ? 38 : 32} />
      {icon && <StepPic e={icon} className={cn("transition-opacity duration-700", easy ? "h-10 w-10 text-[32px]" : "h-8 w-8 text-[26px]", done && "opacity-45")} />}
      <span className={cn("min-w-0 flex-1 font-semibold leading-snug", easy ? "text-[25px]" : "text-[20px]")}>
        <span className={cn("strike", done ? "text-kmute" : "text-ktext")} data-on={done || undefined}>
          {label}
        </span>
      </span>
      {done && !undo && (
        <span className={cn("tide-fade flex shrink-0 items-center gap-1.5 font-semibold tabular-nums text-kgood", easy ? "text-[19px]" : "text-[15px]")}>
          <Check className={easy ? "h-5 w-5" : "h-4 w-4"} strokeWidth={3} />
          {when ?? "Done"}
        </span>
      )}
    </>
  );
  return (
    <div className="tide-in flex items-center gap-2" style={{ "--i": Math.min(i, 10) } as CSSProperties}>
      {hold && !done ? (
        <HoldButton row onHold={onCheck} caption="Hold" aria-pressed={false} className={shape} water={`color-mix(in srgb, ${color} 20%, transparent)`}>
          {inside}
        </HoldButton>
      ) : (
        <Pressable haptics disabled={done} onClick={onCheck} aria-pressed={done} className={shape}>
          {inside}
        </Pressable>
      )}
      {undo && (
        <button type="button" onClick={undo} className="tide-fade kiosk-tap shrink-0 rounded-full bg-kraise px-5 text-[16px] font-bold text-ktext">
          Undo
        </button>
      )}
    </div>
  );
}
