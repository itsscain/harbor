"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  Bell,
  Cake,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  Gift,
  Heart,
  ListChecks,
  MapPin,
  Pin,
  ShoppingCart,
  Sprout,
  Star,
  Sun,
  Target,
  Ticket,
  UtensilsCrossed,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskEvent, KioskState } from "@/lib/kiosk/types";
import type { Member } from "@/lib/members";
import { eventInvolves, eventMembers, firstName } from "@/lib/members";
import { eventsInRange, spanOnDay, type Occurrence } from "@/lib/calendar/expand";
import { childDayStatus, personDayStatus } from "@/lib/kiosk/childStatus";
import { dayKeyOf, serviceDay, trustedNow, tzOf } from "@/lib/kiosk/time";
import { crewStreak, crewTotals } from "@/lib/kiosk/crew";
import { activeStreak } from "@/lib/kiosk/streak";
import { useWallPrefs } from "@/lib/kiosk/wallPrefs";
import { openSlips, slipsOnBoard } from "@/lib/slips";
import { kidDayScore, scoring } from "@/lib/kiosk/dayScore";
import { ColorWeek, kidColorWeek } from "../slips/ColorWeek";
import { nextBirthday } from "@/lib/kiosk/birthday";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz } from "@/lib/tz";
import { memberInk, memberTint } from "@/lib/kiosk/colors";
import { routineBlocks, type NowBoard, type RoutineBlock } from "@/lib/kiosk/routineDay";
import { formatClock } from "@/lib/kiosk/calendar";
import { dayOffOn, daysOffFrom } from "@/lib/kiosk/dayOff";
import { MemberAvatar, MemberStack } from "../Member";
import { Pressable } from "../Pressable";
import { Rolling } from "../fx/Rolling";
import { useBox } from "../fx/useBox";
import { KCard, KEmpty, KSectionHeader, KSegmented } from "../ui";
import { DayBar, type DaySpan } from "./DayBar";
import { RightNow } from "./RightNow";
import { KidSpot } from "./KidSpot";
import { useChoreMarks } from "./useChoreMarks";
import { useKidBoats } from "./kidBoats";
import { cn } from "@/lib/cn";
import { StepPic } from "../StepPic";

type Kiosk = ReturnType<typeof useKiosk>;

/* ─────────────────────────────────────────────────────────────────────────────
   TODAY (Harbor 3) — total transparency at a glance: what's happening today and who
   it's for (left), and where every person in the family is with their day (right),
   with dinner, the lists, the next countdown and notes underneath.
   While a routine's time is open it becomes RIGHT NOW: every kid's next step (RightNow.tsx),
   with this schedule one tap away.
   ──────────────────────────────────────────────────────────────────────────── */

export type TodayMode = "now" | "schedule";

type AgendaItem = {
  o: Occurrence<KioskEvent>;
  e: KioskEvent;
  who: Member[];
  span: { start: number; end: number } | null;
  phase: "past" | "now" | "next" | "later";
};

/** What the wall may show of an event: private ones are just "Busy". */
export function wallTitle(e: KioskEvent): string {
  return e.is_private ? "Busy" : e.title;
}

export function buildAgenda(events: KioskEvent[], dayKey: string, tz: string, nowMin: number | null, members: Member[], byId: Map<string, Member>) {
  const items: AgendaItem[] = eventsInRange(events, dayKey, dayKey, tz).map((o) => {
    const span = spanOnDay(o, dayKey, tz);
    return {
      o,
      e: o.event,
      who: eventMembers(o.event, members, byId),
      // An event with no end gets a nominal hour so "now" can light it.
      span: span && o.endMs <= o.startMs ? { start: span.start, end: Math.min(24 * 60, span.start + 60) } : span,
      phase: "later" as AgendaItem["phase"],
    };
  });
  if (nowMin != null) {
    let nextMarked = false;
    for (const it of items) {
      if (!it.span) continue;
      if (it.span.end <= nowMin) it.phase = "past";
      else if (it.span.start <= nowMin) it.phase = "now";
      else if (!nextMarked) {
        it.phase = "next";
        nextMarked = true;
      }
    }
  }
  return { allDay: items.filter((i) => !i.span), timed: items.filter((i) => i.span) };
}

export function untilLabel(min: number): string {
  if (min < 1) return "now";
  if (min < 60) return `in ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `in ${h} hr ${m} min` : `in ${h} hr`;
}

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(toKey + "T12:00:00Z") - Date.parse(fromKey + "T12:00:00Z")) / 86_400_000);
}

export function TodayView({
  kiosk,
  now,
  members,
  byId,
  filter,
  board = null,
  mode = "schedule",
  onMode,
  onOpenMember,
  onOpenCalendar,
  onOpenLists,
  onOpenMeals,
}: {
  kiosk: Kiosk;
  now: number;
  members: Member[];
  byId: Map<string, Member>;
  filter: string | null;
  /** The routine board, while a routine's time is open. */
  board?: NowBoard | null;
  mode?: TodayMode;
  onMode?: (m: TodayMode) => void;
  onOpenMember: (m: Member) => void;
  onOpenCalendar: () => void;
  onOpenLists: () => void;
  onOpenMeals?: () => void;
}) {
  const state = kiosk.state as KioskState;
  const snap = state.snapshot;
  const tz = tzOf(state);
  const nowMin = minutesIntoDayInTz(now, tz);
  // The calendar's "today" is the family's date now (the economy's service day can freeze on a
  // suspect clock; events shouldn't).
  const todayKey = dayKeyInTz(now, tz);
  const tomorrowKey = dayKeyInTz(now + 86_400_000 + 3_600_000, tz); // +25h clears DST days
  const agenda = useMemo(() => buildAgenda(snap.events ?? [], todayKey, tz, nowMin, members, byId), [snap.events, todayKey, tz, nowMin, members, byId]);
  const tomorrow = useMemo(() => buildAgenda(snap.events ?? [], tomorrowKey, tz, null, members, byId), [snap.events, tomorrowKey, tz, members, byId]);
  // Checking a chore off works the same wherever a kid's spot is (and a check just made lives
  // through a flip between the board and the schedule).
  const marks = useChoreMarks(kiosk);
  const drawBoat = useKidBoats(kiosk);
  const boats = useWallPrefs().boats ? drawBoat : null;
  const kidById = useMemo(() => new Map(snap.children.map((c) => [c.id, c])), [snap.children]);
  const kids = members.filter((m) => m.kind === "child" && kidById.has(m.id));
  // How many days in a row every kid has finished a routine (two kids or more make a crew).
  const run = crewStreak(state.streaks, kids.map((k) => k.id), dayKeyOf(now));

  const toggle = board ? (
    <KSegmented<TodayMode>
      label="Today"
      value={mode}
      onChange={(m) => onMode?.(m)}
      items={[
        { key: "now", label: "Right now" },
        { key: "schedule", label: "Schedule" },
      ]}
    />
  ) : null;

  /** A kid's spot: the same one between routines and beside the board. */
  const spot = (m: Member, i: number) => {
    const next = agenda.timed.find((it) => it.phase !== "past" && it.phase !== "now" && it.who.some((w) => w.id === m.id));
    return (
      <KidSpot
        key={m.id}
        state={state}
        child={kidById.get(m.id)!}
        member={m}
        marks={marks}
        boat={boats}
        streak={activeStreak(state.streaks, m.id)}
        event={next ? { time: formatTimeInTz(next.o.startMs, tz), title: wallTitle(next.e) } : null}
        dim={!!filter && filter !== m.id}
        focus={filter === m.id}
        index={i}
        onOpen={() => onOpenMember(m)}
        onNow={board && mode !== "now" ? () => onMode?.("now") : null}
      />
    );
  };

  if (board && mode === "now") {
    // Every kid is on Today, in the family's order. The ones whose routine is open get the big
    // card; the others keep their spot beside it (a big family: a short row each underneath).
    const resting = kids.filter((m) => !board.kids.some((k) => k.child.id === m.id));
    const beside = kids.length <= SPOTS_ON_BOARD;
    return (
      <>
        <RightNow
          kiosk={kiosk}
          board={board}
          filter={filter}
          right={toggle}
          boats={boats}
          marks={marks}
          run={run}
          order={kids.map((m) => m.id)}
          spot={beside ? (id, i) => spot(byId.get(id)!, i) : null}
          rest={
            !beside && resting.length > 0 ? (
              <ul className="now-rest" style={{ "--n": Math.min(4, resting.length) } as CSSProperties}>
                {resting.map((m, i) => (
                  <MemberRow key={m.id} member={m} state={state} next={null} tight={resting.length > 3} dim={!!filter && filter !== m.id} focus={false} i={i} onOpen={() => onOpenMember(m)} />
                ))}
              </ul>
            ) : null
          }
          onOpenChild={(id) => {
            const m = byId.get(id);
            if (m) onOpenMember(m);
          }}
        />
        {marks.gate}
      </>
    );
  }
  return (
    <>
      <Schedule
        kiosk={kiosk}
        now={now}
        members={members}
        byId={byId}
        filter={filter}
        toggle={toggle}
        agenda={agenda}
        tomorrow={tomorrow}
        kids={kids}
        run={run}
        spot={spot}
        onNow={board ? () => onMode?.("now") : null}
        onOpenMember={onOpenMember}
        onOpenCalendar={onOpenCalendar}
        onOpenLists={onOpenLists}
        onOpenMeals={onOpenMeals}
      />
      {marks.gate}
    </>
  );
}

/** Up to this many kids all keep their place on the board (a card or their spot, in the family's
 *  order); a still bigger family's resting kids are short rows under the cards. */
const SPOTS_ON_BOARD = 8;

/** Three or four kids each get a full column of the wall, with the day in a band underneath (a
 *  spot squeezed beside the schedule was too narrow to read: asked for 2026-12-15). One or two
 *  kids have room beside the day; five or more need two rows, so the day stays at the side. */
const STACK_FROM = 3;
const STACK_TO = 4;

/** How Today is shared out between the day (left) and the kids' spots (right), by how many kids:
 *  [the day's share, the spots' share, spots across]. (Three and four kids don't use it: above.) */
function shares(kids: number): [number, number, number] {
  if (kids <= 1) return [56, 44, 1];
  if (kids === 2) return [43, 57, 2];
  if (kids === 3) return [35, 65, 3];
  if (kids === 4) return [40, 60, 2];
  if (kids <= 6) return [33, 67, 3];
  return [27, 73, 4];
}

/** One line of the day: an event, or a routine's time. */
type DayRow =
  | { kind: "event"; key: string; start: number; end: number; phase: AgendaItem["phase"]; item: AgendaItem }
  | { kind: "routine"; key: string; start: number; end: number; phase: AgendaItem["phase"]; block: RoutineBlock };

function Schedule({
  kiosk,
  now,
  members,
  byId,
  filter,
  toggle,
  agenda,
  tomorrow,
  kids,
  run,
  spot,
  onNow,
  onOpenMember,
  onOpenCalendar,
  onOpenLists,
  onOpenMeals,
}: {
  kiosk: Kiosk;
  now: number;
  members: Member[];
  byId: Map<string, Member>;
  filter: string | null;
  toggle: ReactNode;
  /** Today's events and tomorrow's (worked out once, by TodayView). */
  agenda: ReturnType<typeof buildAgenda>;
  tomorrow: ReturnType<typeof buildAgenda>;
  kids: Member[];
  /** Days in a row every kid has finished a routine. */
  run: number;
  spot: (m: Member, i: number) => ReactNode;
  /** Open the routine board (only while a routine is open). */
  onNow: (() => void) | null;
  onOpenMember: (m: Member) => void;
  onOpenCalendar: () => void;
  onOpenLists: () => void;
  onOpenMeals?: () => void;
}) {
  const [earlier, setEarlier] = useState(false);
  const [dayRef, dayBox] = useBox<HTMLDivElement>();
  const state = kiosk.state as KioskState;
  const snap = state.snapshot;
  const tz = tzOf(state);
  const today = serviceDay(state);
  const nowMin = minutesIntoDayInTz(now, tz);
  const todayKey = dayKeyInTz(now, tz);

  const keep = (it: AgendaItem) => !filter || eventInvolves(it.e, it.who, filter);
  const allDay = agenda.allDay.filter(keep);
  const timed = agenda.timed.filter(keep);
  const tomorrowAll = [...tomorrow.allDay, ...tomorrow.timed].filter(keep);
  const filtered = filter ? byId.get(filter) ?? null : null;
  // A birthday is the first thing on the day.
  const birthdays = snap.children.flatMap((c) => {
    const b = nextBirthday(c.birthday);
    return b?.daysUntil === 0 ? [{ id: c.id, name: firstName(c.name), turning: b.turning, color: byId.get(c.id)?.color ?? "var(--k-beacon)" }] : [];
  });
  // A day off school (for everyone, or for the kids who are home): said once, up top.
  const off = daysOffFrom(snap.household.settings as Record<string, unknown> | null);
  const everyoneOff = dayOffOn(off, todayKey);
  const home = everyoneOff ? [] : snap.children.filter((c) => dayOffOn(off, todayKey, c.id));
  const offNote = everyoneOff ? (everyoneOff.label ? `${everyoneOff.label} · no school today` : "No school today") : home.length ? `${home.map((c) => firstName(c.name)).join(" & ")} ${home.length > 1 ? "are" : "is"} home today` : null;

  // The kids' routines are part of the day too — school morning, after school, bedtime.
  const blocks = routineBlocks(state).filter((b) => !filter || b.kids.some((k) => k.childId === filter));
  const rows: DayRow[] = [
    ...timed.map((it): DayRow => ({ kind: "event", key: it.o.key, start: it.span!.start, end: it.span!.end, phase: it.phase, item: it })),
    ...blocks.map((b): DayRow => ({
      kind: "routine",
      key: `routine:${b.key}`,
      start: b.start,
      end: b.end,
      phase: b.end <= nowMin ? "past" : b.start <= nowMin ? "now" : "later",
      block: b,
    })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  // One "next": whichever comes first, event or routine.
  const nextRow = rows.find((r) => r.start > nowMin);
  for (const r of rows) if (r.phase === "next" || r === nextRow) r.phase = r === nextRow ? "next" : "later";
  const past = rows.filter((r) => r.phase === "past");
  const ahead = rows.filter((r) => r.phase !== "past");
  // What's over folds into one line (a tap opens it), so the day ahead leads — and once the
  // day is over, tomorrow does.
  const folded = past.length > 1 && !earlier;
  const tomorrowItems = tomorrowAll.slice(0, ahead.length <= 1 ? 6 : ahead.length <= 3 ? 4 : 3);
  const spans: DaySpan[] = rows.map((r) =>
    r.kind === "event"
      ? { key: r.key, start: r.start, end: r.end, color: colorOf(r.item) }
      : { key: r.key, start: r.start, end: r.end, color: "var(--k-water)", soft: true },
  );

  // With kids, their spots lead and the day sits beside them; a home of grown-ups keeps the
  // day wide and a row each.
  const crew = kids.length > 0;
  const adults = crew ? members.filter((m) => m.kind !== "child") : [];
  const [dayShare, crewShare, across] = shares(kids.length);
  // Three or four kids: every kid gets a full column across the whole wall (the same place and
  // the same width as their card on the routine board), and the day sits in a band under them.
  const stack = kids.length >= STACK_FROM && kids.length <= STACK_TO;
  // (A narrow day: the faces on the right give way, and a long title wraps instead of being cut.)
  const slim = crew && !stack && (dayBox ? dayBox.w < 470 : kids.length >= 3);
  // (One meter for the whole family's day, once there's a family and something to do.)
  const totals = crew && kids.length > 1 ? crewTotals(state) : null;
  const team = totals && totals.total > 0 ? totals : null;

  const chips = (allDay.length > 0 || offNote || birthdays.length > 0) && (
    <>
      {birthdays.map((b) => (
        <span key={b.id} className="tide-fade inline-flex max-w-full items-center gap-2 rounded-full py-1.5 pl-2.5 pr-3.5 text-[15px] font-semibold text-ktext" style={{ background: memberTint(b.color, 18), boxShadow: `inset 0 0 0 1px ${memberTint(b.color, 44)}` }}>
          <Cake className="h-4 w-4 shrink-0" strokeWidth={2.4} style={{ color: memberInk(b.color) }} />
          <span className="truncate">
            Happy birthday, {b.name}!{b.turning ? ` ${b.turning} today` : ""}
          </span>
        </span>
      ))}
      {offNote && (
        <span className="tide-fade inline-flex max-w-full items-center gap-2 rounded-full bg-kbeacon/14 py-1.5 pl-2.5 pr-3.5 text-[15px] font-semibold text-ktext" style={{ boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--k-beacon) 34%, transparent)" }}>
          <Sun className="h-4 w-4 shrink-0 text-kbeacon" strokeWidth={2.4} />
          <span className="truncate">{offNote}</span>
        </span>
      )}
      {allDay.map((it) => (
        <AllDayChip key={it.o.key} item={it} slim={slim} />
      ))}
    </>
  );

  if (stack) {
    const clock = (min: number) => formatClock(`${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`);
    const side = adults.length + (team ? 1 : 0);
    return (
      <div className="today" data-stack>
        <div className="crew-grid" style={{ "--cols": kids.length } as CSSProperties}>
          {kids.map((m, i) => spot(m, i))}
        </div>
        <div className="today__band" data-side={side > 0 || undefined}>
          {/* ── The day, one line each: what's on now, what's next, then tomorrow ── */}
          <KCard className="tide-in flex min-h-0 min-w-0 flex-col rounded-[24px]" style={{ "--i": kids.length } as CSSProperties}>
            <div className="flex min-h-11 items-center gap-2 pl-4 pr-2 pt-1.5">
              <CalendarDays className="h-[18px] w-[18px] shrink-0 text-kwater" strokeWidth={2.2} />
              <h2 className="truncate font-display text-[18px] font-bold text-ktext">{filtered ? `${firstName(filtered.name)}'s day` : "Today"}</h2>
              <span className="ml-auto flex shrink-0 items-center">
                {toggle ?? (
                  <Pressable haptics onClick={onOpenCalendar} className="kiosk-tap flex items-center gap-1 rounded-xl px-3 text-sm font-semibold text-kwater hover:bg-kraise/70">
                    Calendar <ChevronRight className="h-4 w-4" />
                  </Pressable>
                )}
              </span>
            </div>
            <div key={filter ?? "everyone"} className="soft-scroll tide-fade min-h-0 flex-1 overflow-y-auto px-2 pb-2">
              {chips && <div className="flex flex-wrap gap-2 px-2 pb-1.5">{chips}</div>}
              {ahead.length === 0 && tomorrowAll.length === 0 ? (
                <p className="px-2 py-2 text-[16px] font-medium text-kmute">{rows.length === 0 && allDay.length === 0 ? (filtered ? `A clear day for ${firstName(filtered.name)}.` : "A clear day.") : "That's everything for today."}</p>
              ) : (
                <ol>
                  {ahead.map((r, i) =>
                    r.kind === "event" ? (
                      <BandLine
                        key={r.key}
                        phase={r.phase}
                        time={formatTimeInTz(r.item.o.startMs, tz)}
                        color={colorOf(r.item)}
                        title={wallTitle(r.item.e)}
                        // (Who it's for gives way to "in 20 min": there's one line.)
                        sub={r.phase === "now" || (r.phase === "next" && r.start - nowMin <= 180) ? null : r.item.who.length ? r.item.who.map((m) => firstName(m.name)).join(", ") : r.item.e.person_label || null}
                        pill={<NextPill phase={r.phase} start={r.start} nowMin={nowMin} />}
                        i={i}
                      />
                    ) : (
                      <BandRoutine key={r.key} block={r.block} phase={r.phase} time={clock(r.start)} byId={byId} nowMin={nowMin} i={i} onNow={onNow} onOpenMember={onOpenMember} />
                    ),
                  )}
                  {ahead.length === 0 && <li className="px-2 py-1.5 text-[15px] font-medium text-kmute">That&apos;s everything for today.</li>}
                  {tomorrowAll.slice(0, ahead.length <= 1 ? 4 : 2).map((it, i) => (
                    <BandLine
                      key={`t:${it.o.key}`}
                      phase="later"
                      time={it.span ? formatTimeInTz(it.o.startMs, tz) : "All day"}
                      day={i === 0 ? "Tomorrow" : null}
                      color={colorOf(it)}
                      title={wallTitle(it.e)}
                      sub={null}
                      pill={null}
                      quiet
                      i={ahead.length + i}
                    />
                  ))}
                </ol>
              )}
            </div>
          </KCard>

          {/* ── The family's day together, and the grown-ups ── */}
          {side > 0 && (
            <ul className="now-rest crew-side" data-many={side > 3 || undefined}>
              {team && <TeamCell done={team.done} total={team.total} run={run} i={kids.length} />}
              {adults.map((m, i) => (
                <MemberRow key={m.id} member={m} state={state} next={null} tight dim={!!filter && filter !== m.id} focus={filter === m.id} i={kids.length + i} onOpen={() => onOpenMember(m)} />
              ))}
            </ul>
          )}

          <HouseTiles state={state} today={today} tz={tz} now={now} onOpenLists={onOpenLists} onOpenMeals={onOpenMeals} quad />
        </div>
      </div>
    );
  }

  return (
    <div
      className={crew ? "today" : "grid h-full min-h-0 grid-cols-[minmax(0,57fr)_minmax(0,43fr)] grid-rows-[minmax(0,1fr)_auto] gap-4 px-5 pb-5 pt-3 portrait:grid-cols-1 portrait:grid-rows-[minmax(0,1.25fr)_minmax(0,1fr)_auto]"}
      style={crew ? ({ "--agenda": `${dayShare}fr`, "--crew": `${crewShare}fr` } as CSSProperties) : undefined}
    >
      {/* ── The day's schedule ─────────────────────────────────────────────── */}
      <KCard className="tide-in flex min-h-0 flex-col rounded-[24px]">
        <div ref={dayRef} className={cn("pb-2 pt-4 [&>:first-child]:min-h-11", slim ? "px-4" : "px-5")}>
          <KSectionHeader
            title={filtered ? `${firstName(filtered.name)}'s day` : "Today"}
            icon={CalendarDays}
            right={
              toggle ?? (
                <Pressable
                  haptics
                  onClick={onOpenCalendar}
                  className="kiosk-tap flex items-center gap-1 rounded-xl px-3 text-sm font-semibold text-kwater hover:bg-kraise/70"
                >
                  Calendar <ChevronRight className="h-4 w-4" />
                </Pressable>
              )
            }
          />
          <div className="mt-4">
            <DayBar nowMin={nowMin} spans={spans} />
          </div>
          {chips && <div className="mt-3 flex flex-wrap gap-2">{chips}</div>}
        </div>

        {/* (Keyed by who's being shown: the day drifts in again when you pick a person.) */}
        <div key={filter ?? "everyone"} className={cn("soft-scroll tide-fade min-h-0 flex-1 overflow-y-auto pb-3", slim ? "px-2" : "px-3")}>
          {rows.length === 0 && allDay.length === 0 ? (
            <KEmpty
              icon={CalendarDays}
              title={filtered ? `A clear day for ${firstName(filtered.name)}` : "A clear day"}
              hint="Add events from the Harbor app — they show up here right away."
            />
          ) : rows.length === 0 ? (
            <p className="px-3 py-4 text-[15px] text-kmute">No set times today.</p>
          ) : (
            <ol className="space-y-1">
              {past.length > 1 && (
                <li>
                  <button
                    type="button"
                    onClick={() => setEarlier((v) => !v)}
                    aria-expanded={earlier}
                    className={cn("kiosk-tap flex w-full items-center gap-2 rounded-2xl text-left text-[15px] font-semibold text-kmute", slim ? "px-3" : "px-4")}
                  >
                    <Check className="h-4 w-4" strokeWidth={2.6} />
                    Earlier today · {past.length}
                    <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform duration-500 ease-[var(--ease-tide)]", earlier && "rotate-180")} />
                  </button>
                </li>
              )}
              {(folded ? ahead : rows).map((r, i) =>
                r.kind === "event" ? (
                  <AgendaRow key={r.key} item={r.item} phase={r.phase} tz={tz} nowMin={nowMin} i={i} slim={slim} />
                ) : (
                  <RoutineRow key={r.key} block={r.block} phase={r.phase} byId={byId} nowMin={nowMin} i={i} slim={slim} onNow={onNow} onOpenMember={onOpenMember} />
                ),
              )}
              {ahead.length === 0 && (
                <li className={cn("py-3 text-[16px] font-medium text-kmute", slim ? "px-3" : "px-4")}>That&apos;s everything for today.</li>
              )}
            </ol>
          )}

          <div className={cn("mt-3 border-t border-kline/50 pt-3", slim ? "mx-1" : "mx-2")}>
            <p className="px-2 text-[15px] font-bold text-kmute">Tomorrow</p>
            {tomorrowItems.length === 0 ? (
              <p className="px-2 py-2 text-[15px] text-kmute">Nothing planned yet.</p>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {tomorrowItems.map((it) => (
                  <li key={it.o.key} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                    <span className={cn("shrink-0 text-[15px] font-semibold tabular-nums text-kmute", slim ? "w-[68px]" : "w-[76px]")}>
                      {it.span ? formatTimeInTz(it.o.startMs, tz) : "All day"}
                    </span>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(it) }} />
                    <span className="min-w-0 flex-1 truncate text-[16px] font-medium text-ktext">{wallTitle(it.e)}</span>
                    {!slim && <MemberStack members={it.who} size={24} />}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </KCard>

      {crew ? (
        /* ── Everyone: a spot per kid, then the grown-ups and the family's day together ── */
        <section className="today__crew" aria-label="Family">
          <div className="crew-grid" style={{ "--cols": across } as CSSProperties}>
            {kids.map((m, i) => spot(m, i))}
          </div>
          {(adults.length > 0 || team) && (
            <ul className="now-rest crew-adults" style={{ "--n": Math.min(4, adults.length + (team ? 1 : 0)) } as CSSProperties}>
              {team && <TeamCell done={team.done} total={team.total} run={run} i={kids.length} />}
              {adults.map((m, i) => (
                <MemberRow key={m.id} member={m} state={state} next={null} tight dim={!!filter && filter !== m.id} focus={filter === m.id} i={kids.length + i} onOpen={() => onOpenMember(m)} />
              ))}
            </ul>
          )}
        </section>
      ) : (
        /* ── The family (a home of grown-ups) ───────────────────────────────── */
        <KCard className="tide-in flex min-h-0 flex-col rounded-[24px]" style={{ "--i": 1 } as CSSProperties}>
          <div className="px-5 pb-1 pt-4 [&>*]:min-h-11">
            <KSectionHeader title="Family" icon={Users} />
          </div>
          <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {members.length === 0 ? (
              <KEmpty icon={Users} title="No one here yet" hint="Add your family in the Harbor app." />
            ) : (
              // Up to five people are rows; a bigger family is two columns. Either way they share
              // the height evenly, so nobody is hidden below a scroll.
              <ul className={cn("h-full gap-1", members.length > 5 ? "grid auto-rows-[minmax(72px,1fr)] grid-cols-2" : "flex flex-col portrait:grid portrait:auto-rows-[minmax(72px,1fr)] portrait:grid-cols-2")}>
                {members.map((m, i) => (
                  <MemberRow
                    key={m.id}
                    member={m}
                    state={state}
                    next={rows.find((r) => r.kind === "event" && r.phase !== "past" && r.item.who.some((w) => w.id === m.id)) ?? null}
                    tight={members.length > 5}
                    dim={!!filter && filter !== m.id}
                    focus={filter === m.id}
                    i={i}
                    onOpen={() => onOpenMember(m)}
                  />
                ))}
              </ul>
            )}
          </div>
        </KCard>
      )}

      {/* ── The house: dinner, lists, countdowns, notes ───────────────────── */}
      <HouseTiles state={state} today={today} tz={tz} now={now} onOpenLists={onOpenLists} onOpenMeals={onOpenMeals} />
    </div>
  );
}

/** The family's day together: one meter for every kid's list. Nobody is ranked on it; what it
 *  counts toward is everyone being done (lib/kiosk/crew.ts says why). */
function TeamCell({ done, total, run, i }: { done: number; total: number; run: number; i: number }) {
  const all = total > 0 && done >= total;
  return (
    <li className="crew-team tide-in" data-done={all || undefined} style={{ "--i": i + 2 } as CSSProperties}>
      <span className="sr-only">{`Everyone together: ${done} of ${total} done today${run >= 2 ? `. ${run} days in a row.` : "."}`}</span>
      <span className="crew-team__top" aria-hidden>
        <span className="truncate">{all ? "Everyone's done today" : "Everyone today"}</span>
        {run >= 2 && (
          <span className="spot__streak" title={`${run} days in a row`}>
            <Flame className="h-[15px] w-[15px] fill-current" strokeWidth={2} aria-hidden />
            {run}
          </span>
        )}
      </span>
      <span className="crew-team__meter" aria-hidden>
        <span className="crew-team__bar">
          <span className="fill-tide" style={{ transform: `scaleX(${total ? Math.min(1, done / total) : 0})` }} />
        </span>
        <span className="crew-team__count">
          <Rolling value={done} />
          <i>/{total}</i>
        </span>
      </span>
    </li>
  );
}

function colorOf(it: AgendaItem): string {
  if (it.who.length === 1) return it.who[0].color;
  return it.e.color || "var(--k-water)";
}

export function AllDayChip({ item, slim = false }: { item: AgendaItem; /** A narrow day: a long title takes a second line instead of being cut. */ slim?: boolean }) {
  const c = colorOf(item);
  const who = item.who.length > 0 ? item.who.map((m) => firstName(m.name)).join(", ") : null;
  return (
    <span
      className={cn("inline-flex max-w-full gap-2 py-1.5 pl-2.5 pr-3.5 text-[15px] font-semibold text-ktext", slim ? "items-start rounded-[16px] leading-snug" : "items-center rounded-full")}
      style={{ background: memberTint(c, 16), boxShadow: `inset 0 0 0 1px ${memberTint(c, 40)}` }}
    >
      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", slim && "mt-[5px]")} style={{ background: c }} />
      {slim ? (
        <span className="line-clamp-2 min-w-0">
          {wallTitle(item.e)}
          {who && <span className="font-medium text-kmute"> · {who}</span>}
        </span>
      ) : (
        <>
          <span className="truncate">{wallTitle(item.e)}</span>
          {who && <span className="shrink-0 font-medium text-kmute">· {who}</span>}
        </>
      )}
    </span>
  );
}

type Phase = AgendaItem["phase"];

/** "in 45 min" — only for the very next thing, and only once it's close enough to matter. */
function NextPill({ phase, start, nowMin }: { phase: Phase; start: number; nowMin: number }) {
  if (phase === "now")
    return <span className="shrink-0 rounded-full bg-kwater px-2.5 py-0.5 text-[14px] font-bold text-konwater">Now</span>;
  if (phase === "next" && start - nowMin <= 180)
    return <span className="shrink-0 rounded-full bg-kwater/14 px-2.5 py-0.5 text-[14px] font-bold tabular-nums text-ktext">{untilLabel(start - nowMin)}</span>;
  return null;
}

/** The day in the band under the kids: one line each (time · color · what · who). */
function BandLine({
  phase,
  time,
  day = null,
  color,
  title,
  sub,
  pill,
  quiet = false,
  onClick,
  i,
}: {
  phase: Phase;
  time: string;
  /** A word over the time ("Tomorrow"), on the first line of another day. */
  day?: string | null;
  color: string;
  title: string;
  sub: string | null;
  pill: ReactNode;
  /** Not today's: said more quietly. */
  quiet?: boolean;
  onClick?: (() => void) | null;
  i: number;
}) {
  const body = (
    <>
      <span className="w-[78px] shrink-0 text-right leading-none">
        {day && <span className="mb-1 block text-[13px] font-bold uppercase tracking-wide text-kmute">{day}</span>}
        <span className={cn("block text-[16px] font-bold tabular-nums", quiet ? "text-kmute" : "text-ktext")}>{time}</span>
      </span>
      <span className="h-6 w-1.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className={cn("line-clamp-2 min-w-0 font-display font-bold leading-[1.15]", quiet ? "text-[16px] text-ktext/80" : "text-[18px] text-ktext")}>{title}</span>
        {sub && <span className="min-w-0 shrink-[99] truncate text-[15px] font-medium text-kmute">{sub}</span>}
      </span>
      {pill}
    </>
  );
  // (A line that can be tapped is a full 44px target; one that only tells is a little shorter.)
  const cls = cn("flex w-full items-center gap-3 rounded-2xl px-2 py-1 text-left", onClick ? "min-h-11" : "min-h-10");
  const style: CSSProperties | undefined = phase === "now" ? { background: memberTint(color, 13), boxShadow: `inset 0 0 0 1.5px ${memberTint(color, 30)}` } : undefined;
  return (
    <li className="tide-in" style={{ "--i": i + 1 } as CSSProperties}>
      {onClick ? (
        <Pressable haptics fx="navigate-in" onClick={onClick} className={cls} style={style}>
          {body}
        </Pressable>
      ) : (
        <div className={cls} style={style}>
          {body}
        </div>
      )}
    </li>
  );
}

/** A routine's time, as one line of the band. */
function BandRoutine({ block, phase, time, byId, nowMin, i, onNow, onOpenMember }: { block: RoutineBlock; phase: Phase; time: string; byId: Map<string, Member>; nowMin: number; i: number; onNow: (() => void) | null; onOpenMember: (m: Member) => void }) {
  const kids = block.kids.map((k) => ({ ...k, m: byId.get(k.childId) })).filter((k) => !!k.m);
  const ready = kids.filter((k) => k.finished).length;
  const all = kids.length > 0 && ready === kids.length;
  const names = kids.map((k) => firstName(k.m!.name)).join(", ");
  const grownUp = kids.length > 0 && kids.every((k) => k.grownUp) ? kids[0].m! : null;
  return (
    <BandLine
      phase={phase}
      time={time}
      color="var(--k-water)"
      title={block.name}
      sub={all ? (kids.length === 1 ? `${names} is done` : "Everyone's done") : ready > 0 ? `${ready} of ${kids.length} ready` : names}
      pill={all ? <Check className="h-5 w-5 shrink-0 text-kgood" strokeWidth={3} aria-label="Everyone's done" /> : <NextPill phase={phase} start={block.start} nowMin={nowMin} />}
      onClick={grownUp ? () => onOpenMember(grownUp) : phase === "now" ? onNow : null}
      i={i}
    />
  );
}

/** One line of the day. Everything in it lines up: time · color · what · who. */
function DayLine({
  phase,
  start,
  end,
  bar,
  tint,
  title,
  sub,
  pill,
  right,
  onClick,
  i,
  slim = false,
}: {
  phase: Phase;
  start: string;
  end: string | null;
  bar: ReactNode;
  tint: string;
  title: string;
  sub: ReactNode;
  pill: ReactNode;
  right: ReactNode;
  onClick?: (() => void) | null;
  i: number;
  /** The day is a narrow column beside the kids' spots: a long title wraps, no faces on the right. */
  slim?: boolean;
}) {
  const body = (
    <>
      <span className={cn("shrink-0 text-right", slim ? "w-[68px]" : "w-[86px]")}>
        <span className={cn("block font-bold leading-tight tabular-nums text-ktext", slim ? "text-[16px]" : "text-[18px]")}>{start}</span>
        {end && <span className="mt-0.5 block text-[14px] font-medium tabular-nums text-kmute">{end}</span>}
      </span>
      {bar}
      <span className="min-w-0 flex-1">
        <span className={cn("flex gap-2", slim ? "flex-wrap items-center gap-y-1" : "items-center")}>
          <span className={cn("font-display font-bold leading-tight text-ktext", slim ? "line-clamp-2 text-[19px]" : "truncate text-[21px]")}>{title}</span>
          {pill}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[15px] font-medium text-kmute">{sub}</span>
      </span>
      {!slim && right}
    </>
  );
  const cls = cn(
    "flex w-full items-center rounded-[20px] px-2 py-2.5 text-left transition-[opacity,background-color] duration-700",
    slim ? "gap-3" : "gap-3.5",
    phase === "past" && "opacity-45",
  );
  const style: CSSProperties | undefined = phase === "now" ? { background: memberTint(tint, 13), boxShadow: `inset 0 0 0 1.5px ${memberTint(tint, 30)}` } : undefined;
  return (
    <li className="tide-in" style={{ "--i": i + 1 } as CSSProperties}>
      {onClick ? (
        <Pressable haptics fx="navigate-in" onClick={onClick} className={cls} style={style}>
          {body}
        </Pressable>
      ) : (
        <div className={cls} style={style}>
          {body}
        </div>
      )}
    </li>
  );
}

export function AgendaRow({ item, phase, tz, nowMin, i, slim = false }: { item: AgendaItem; phase: Phase; tz: string; nowMin: number; i: number; slim?: boolean }) {
  const { o, e, who, span } = item;
  const c = colorOf(item);
  const whoText = who.length ? who.map((m) => firstName(m.name)).join(", ") : e.person_label || "Everyone";
  return (
    <DayLine
      phase={phase}
      start={formatTimeInTz(o.startMs, tz)}
      end={o.endMs > o.startMs && o.endKey === o.startKey ? formatTimeInTz(o.endMs, tz) : null}
      bar={<span className="w-1.5 shrink-0 self-stretch rounded-full" style={{ background: c }} />}
      tint={c}
      title={wallTitle(e)}
      pill={<NextPill phase={phase} start={span?.start ?? 0} nowMin={nowMin} />}
      sub={
        <>
          <span className="shrink-0 truncate" style={who.length === 1 ? { color: memberInk(who[0].color, 58) } : undefined}>
            {whoText}
          </span>
          {e.location && !e.is_private && (
            <>
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{e.location}</span>
            </>
          )}
        </>
      }
      right={<MemberStack members={who} size={34} max={3} />}
      i={i}
      slim={slim}
    />
  );
}

/** The kids' routine times are part of the day: "School morning 6:30–8:00", with how far along
 *  each kid is. While one is open, tapping it goes to everyone's next step. */
function RoutineRow({
  block,
  phase,
  byId,
  nowMin,
  i,
  slim = false,
  onNow,
  onOpenMember,
}: {
  block: RoutineBlock;
  phase: Phase;
  byId: Map<string, Member>;
  nowMin: number;
  i: number;
  slim?: boolean;
  onNow: (() => void) | null;
  onOpenMember: (m: Member) => void;
}) {
  const clock = (min: number) => formatClock(`${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`);
  const kids = block.kids.map((k) => ({ ...k, m: byId.get(k.childId) })).filter((k) => !!k.m);
  const ready = kids.filter((k) => k.finished).length;
  const all = kids.length > 0 && ready === kids.length;
  const names = kids.map((k) => firstName(k.m!.name)).join(", ");
  // A grown-up's own routine opens their page (any time of day); the kids' opens the board.
  const grownUp = kids.length > 0 && kids.every((k) => k.grownUp) ? kids[0].m! : null;
  return (
    <DayLine
      phase={phase}
      start={clock(block.start)}
      end={clock(block.end)}
      bar={
        <span className="flex w-1.5 shrink-0 flex-col gap-[3px] self-stretch" aria-hidden>
          {kids.map((k) => (
            <span key={k.childId} className="w-1.5 flex-1 rounded-full" style={{ background: memberTint(k.m!.color, 75) }} />
          ))}
        </span>
      }
      tint="var(--k-water)"
      title={block.name}
      pill={all ? <Check className="h-5 w-5 shrink-0 text-kgood" strokeWidth={3} aria-label="Everyone's done" /> : <NextPill phase={phase} start={block.start} nowMin={nowMin} />}
      sub={<span className="truncate">{all ? (kids.length === 1 ? `${names} is done` : "Everyone's done") : ready > 0 ? `${ready} of ${kids.length} ready` : names}</span>}
      right={
        <span className="flex shrink-0 items-center gap-1">
          {kids.slice(0, 6).map((k) => (
            <MemberAvatar key={k.childId} member={k.m!} size={kids.length > 4 ? 28 : 36} progress={k.total ? k.done / k.total : 0} />
          ))}
        </span>
      }
      onClick={grownUp ? () => onOpenMember(grownUp) : phase === "now" ? onNow : null}
      i={i}
      slim={slim}
    />
  );
}

function MemberRow({
  member,
  state,
  next,
  tight,
  dim,
  focus,
  i,
  onOpen,
}: {
  member: Member;
  state: KioskState;
  next: DayRow | null;
  /** Two columns (six people or more): smaller, two lines. */
  tight: boolean;
  dim: boolean;
  focus: boolean;
  i: number;
  onOpen: () => void;
}) {
  const isKid = member.kind === "child";
  const cs = isKid ? childDayStatus(state, member.id) : null;
  const ps = !isKid ? personDayStatus(state, member.id) : null;
  const total = cs?.total ?? ps?.total ?? 0;
  const done = cs?.done ?? ps?.done ?? 0;
  const waiting = cs?.state === "upcoming";

  let line: { text: string; tone: "good" | "warn" | "calm" | "mute" | "plain" } = { text: "Nothing due today", tone: "mute" };
  if (cs) {
    if (cs.state === "anchor") line = { text: "Taking a calm moment", tone: "calm" };
    else if (cs.state === "reset") line = { text: total ? `Grounded · ${done} of ${total} today` : "Grounded", tone: "warn" };
    else if (cs.state === "done") line = { text: "All done today", tone: "good" };
    else if (waiting) line = { text: `${cs.routineName ?? "Routine"} ${cs.opensLabel ?? "later"}`, tone: "mute" };
    else if (cs.state === "active") line = { text: cs.nextLabel ? `Next: ${cs.nextLabel}` : `${done} of ${total}`, tone: "plain" };
  } else if (ps) {
    if (ps.state === "done") line = { text: "All done today", tone: "good" };
    else if (ps.state === "active") line = { text: ps.nextLabel ? `Next: ${ps.nextLabel}` : `${done} of ${total}`, tone: "plain" };
    else line = { text: member.role === "caregiver" ? "Caregiver" : member.role === "sibling" ? "Big sibling" : member.role === "grandparent" ? "Grandparent" : "Grown-up", tone: "mute" };
  }
  const event = next?.kind === "event" ? next.item : null;
  // Slips stay on a kid's own screen. Only a family that switched the board on sees this, and
  // then only how many are still to make right: something to do, never a tally.
  const onBoard = isKid && slipsOnBoard(state.snapshot.household.settings);
  const toFix = onBoard ? openSlips(state.snapshot.slips, member.id, trustedNow(state)).length : 0;
  // (The same switch puts their day's score here, when the family lets kids see the number.)
  const kid = onBoard && scoring(state).number ? state.snapshot.children.find((c) => c.id === member.id) : undefined;
  const dayPct = kid ? (kidDayScore(state, kid)?.grade.pct ?? null) : null;
  // A kid with a school color chart: their week of colors, under their name (the family's choice).
  const me = isKid ? state.snapshot.children.find((c) => c.id === member.id) : undefined;
  const colors = me ? kidColorWeek(state, me) : null;
  const colorWeek = colors?.chart.board ? colors : null;
  const StatusIcon: LucideIcon | null = line.tone === "good" ? Check : line.tone === "calm" ? Heart : line.tone === "warn" ? Sprout : null;
  return (
    <li className={cn("tide-in min-w-0", !tight && "max-h-[112px] min-h-[62px] flex-1")} style={{ "--i": i + 2 } as CSSProperties}>
      <Pressable
        haptics
        fx="navigate-in"
        onClick={onOpen}
        data-tint={member.color}
        aria-label={`${member.name} — ${line.text}`}
        className={cn("flex h-full w-full items-center rounded-[20px] text-left", tight ? "gap-3 px-2" : "gap-4 px-3", dim ? "opacity-40" : "hover:bg-kraise/50", focus && "bg-kraise/70")}
      >
        <MemberAvatar member={member} size={tight ? 48 : 60} progress={total > 0 ? done / total : null} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className={cn("truncate font-display font-bold leading-tight text-ktext", tight ? "text-[17px]" : "text-[20px]")}>{tight ? firstName(member.name) : member.name}</span>
            {isKid && (
              <span className="flex shrink-0 items-center gap-1 text-kbeacon">
                <Star className="h-[15px] w-[15px] fill-current" />
                <Rolling value={state.points[member.id] ?? 0} className="text-[15px] font-bold" />
              </span>
            )}
            {toFix > 0 && (
              <span className="flex shrink-0 items-center gap-1 text-kwarn" role="img" aria-label={`${toFix} to make right`}>
                <Ticket className="h-[16px] w-[16px]" strokeWidth={2.4} />
                <span className="text-[15px] font-bold tabular-nums">{toFix}</span>
              </span>
            )}
            {dayPct != null && (
              <span className="shrink-0 text-[15px] font-bold tabular-nums text-kmute" role="img" aria-label={`${dayPct} percent so far today`}>
                {dayPct}%
              </span>
            )}
          </span>
          <span
            className={cn(
              "mt-0.5 flex gap-1.5 text-[15px] leading-5",
              line.tone === "good" && "font-semibold text-kgood",
              line.tone === "warn" && "font-semibold text-kwarn",
              line.tone === "calm" && "font-semibold text-kwater",
              line.tone === "mute" && "text-kmute",
              line.tone === "plain" && "text-ktext/85",
            )}
          >
            {StatusIcon && <StatusIcon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.6} />}
            <span className={tight ? "line-clamp-2" : "truncate"}>{line.text}</span>
          </span>
          {colorWeek && <ColorWeek week={colorWeek.week} chart={colorWeek.chart} size={tight ? 13 : 20} letters={!tight} className="mt-1.5" />}
          {event && !tight && !colorWeek && (
            <span className="mt-0.5 block truncate text-[14px] leading-5 text-kmute">
              <span className="font-semibold tabular-nums" style={{ color: memberInk(member.color, 55) }}>
                {formatTimeInTz(event.o.startMs, tzOf(state))}
              </span>{" "}
              {wallTitle(event.e)}
            </span>
          )}
        </span>
        {total > 0 && !tight && (
          <span className="shrink-0 text-[15px] font-semibold tabular-nums text-kmute">
            {done}/{total}
          </span>
        )}
        {!tight && <ChevronRight className="h-5 w-5 shrink-0 text-ksubtle" />}
      </Pressable>
    </li>
  );
}

/* ── House tiles: dinner, lists, countdown, notes ─────────────────────────── */

export function HouseTiles({
  state,
  today,
  tz,
  now,
  onOpenLists,
  onOpenMeals,
  quad = false,
}: {
  state: KioskState;
  today: string;
  tz: string;
  now: number;
  onOpenLists: () => void;
  onOpenMeals?: () => void;
  /** Two by two, in the band under the kids (instead of a row of four across the wall). */
  quad?: boolean;
}) {
  const snap = state.snapshot;
  const meals = (snap.meals ?? []).filter((m) => m.date === today);
  const dinner = meals.find((m) => m.meal_type === "dinner") ?? null;
  const groceries = (snap.list_items ?? []).filter((i) => i.list_kind === "grocery" && !i.checked);
  const todos = (snap.list_items ?? []).filter((i) => i.list_kind === "todo" && !i.checked);

  const countdown = useMemo(() => {
    const evs = (snap.events ?? [])
      .filter((e) => e.is_countdown && !e.deleted_at)
      .map((e) => ({ title: wallTitle(e), days: daysBetween(today, dayKeyInTz(Date.parse(e.starts_at), tz)) }));
    const bdays = snap.children
      .map((c) => {
        const nb = nextBirthday(c.birthday);
        return nb ? { title: `${firstName(c.name)}'s birthday`, days: nb.daysUntil } : null;
      })
      .filter((x): x is { title: string; days: number } => !!x);
    return [...evs, ...bdays].filter((x) => x.days >= 0).sort((a, b) => a.days - b.days)[0] ?? null;
  }, [snap.events, snap.children, today, tz]);

  const note = (snap.wall_messages ?? [])
    .filter((m) => !m.expires_at || Date.parse(m.expires_at) > now)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.created_at < b.created_at ? 1 : -1))[0];
  const due = (snap.reminders ?? []).filter((r) => !r.done && r.due_date <= today && (!r.snoozed_until || r.snoozed_until <= today));

  const hs = (snap.household.settings ?? {}) as Record<string, unknown>;
  const goal = hs.family_goal as { label?: string; target?: number; active?: boolean } | undefined;
  const goalOn = !!(goal?.active && goal.label && (goal.target ?? 0) > 0);
  const goalNow = snap.children.reduce((sum, c) => sum + (state.points[c.id] ?? 0), 0);

  return (
    <div className={quad ? "house-quad" : "col-span-2 grid grid-cols-4 gap-4 portrait:col-span-1 portrait:grid-cols-2"}>
      <Tile icon={UtensilsCrossed} pic={dinner?.emoji} label="Dinner tonight" onClick={onOpenMeals} i={0}>
        {dinner ? (
          <p className="line-clamp-2 font-display text-[19px] font-bold leading-snug text-ktext">{dinner.title}</p>
        ) : (
          <p className="text-[16px] text-kmute">Not planned yet</p>
        )}
      </Tile>

      <Tile icon={ShoppingCart} label="Groceries" onClick={onOpenLists} count={groceries.length || null} i={1}>
        {groceries.length ? (
          <p className="line-clamp-2 text-[16px] font-medium leading-snug text-ktext">
            {groceries
              .slice(0, 4)
              .map((g) => g.name)
              .join(", ")}
          </p>
        ) : (
          <p className="text-[16px] text-kmute">{todos.length ? `${todos.length} to-do${todos.length === 1 ? "" : "s"} left` : "All caught up"}</p>
        )}
      </Tile>

      {countdown ? (
        <Tile icon={Gift} label={countdown.title} tone="beacon" i={2}>
          <p className={cn("flex items-baseline gap-x-1.5 text-[16px] font-medium text-ktext", quad ? "flex-wrap leading-tight" : "truncate")}>
            {countdown.days === 0 ? (
              <span className="font-display text-[24px] font-bold leading-none text-kbeacon">Today!</span>
            ) : (
              <>
                <span className="font-display text-[26px] font-bold leading-none tabular-nums text-kbeacon">{countdown.days}</span>
                {countdown.days === 1 ? "sleep to go" : "sleeps to go"}
              </>
            )}
          </p>
        </Tile>
      ) : goalOn ? (
        <GoalTile label={goal!.label!} target={goal!.target!} current={goalNow} i={2} />
      ) : (
        <Tile icon={ListChecks} label="To-do" onClick={onOpenLists} count={todos.length || null} i={2}>
          <p className="line-clamp-2 text-[16px] text-ktext">
            {todos.length ? todos.slice(0, 3).map((t) => t.name).join(", ") : <span className="text-kmute">Nothing on the list</span>}
          </p>
        </Tile>
      )}

      {due.length > 0 ? (
        <Tile icon={Bell} label="Don't forget" tone="warn" i={3}>
          <p className="line-clamp-2 text-[16px] font-medium leading-snug text-ktext">{due.map((r) => r.title).join(", ")}</p>
        </Tile>
      ) : note ? (
        <Tile icon={Pin} label={note.author_label ? `From ${note.author_label}` : "Family note"} i={3}>
          <p className="line-clamp-2 text-[16px] leading-snug text-ktext">{note.body}</p>
        </Tile>
      ) : goalOn && countdown ? (
        <GoalTile label={goal!.label!} target={goal!.target!} current={goalNow} i={3} />
      ) : (
        <Tile icon={Pin} label="Family note" i={3}>
          <p className="text-[16px] text-kmute">Leave one from the Harbor app.</p>
        </Tile>
      )}
    </div>
  );
}

function GoalTile({ label, target, current, i }: { label: string; target: number; current: number; i: number }) {
  const pct = Math.min(1, current / Math.max(1, target));
  return (
    <Tile icon={Target} label={label} i={i}>
      <div className="flex items-center gap-2.5">
        <div className="h-3 flex-1 overflow-hidden rounded-full" style={{ background: "var(--k-tide-track)" }}>
          <div className="fill-tide h-full origin-left rounded-full" style={{ transform: `scaleX(${pct})`, background: "var(--k-good)" }} />
        </div>
        <span className="text-[15px] font-bold tabular-nums text-kmute">
          {Math.min(current, target)}/{target}
        </span>
      </div>
    </Tile>
  );
}

function Tile({
  icon: Icon,
  pic,
  label,
  count,
  tone,
  onClick,
  children,
  i,
}: {
  icon: LucideIcon;
  /** The family's own picture for what's in the tile (tonight's dinner): it takes the icon's place. */
  pic?: string | null;
  label: string;
  count?: number | null;
  tone?: "beacon" | "warn";
  onClick?: () => void;
  children: ReactNode;
  i: number;
}) {
  const ink = tone === "beacon" ? "text-kbeacon" : tone === "warn" ? "text-kwarn" : "text-kwater";
  const wash = tone === "beacon" ? "bg-kbeacon/12" : tone === "warn" ? "bg-kwarn/12" : "bg-kwater/12";
  const body = (
    <>
      <span className={cn("house-tile__mark flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", wash, ink)}>
        {pic ? <StepPic e={pic} className="h-8 w-8" /> : <Icon className="h-[22px] w-[22px]" strokeWidth={2.1} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[14px] font-bold leading-tight text-kmute">
          <span className="truncate">{label}</span>
          {count != null && <span className="ml-auto rounded-full bg-kraise px-2 text-[14px] tabular-nums text-ktext">{count}</span>}
        </span>
        <span className="mt-1 block min-w-0">{children}</span>
      </span>
    </>
  );
  const cls = "house-tile mat-obsidian tide-in flex min-h-[96px] min-w-0 items-center gap-3.5 rounded-[24px] px-4 py-3 text-left";
  const style = { "--i": i + 3 } as CSSProperties;
  return onClick ? (
    <Pressable haptics fx="navigate-in" onClick={onClick} className={cls} style={style}>
      {body}
    </Pressable>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}
