"use client";

import { useMemo } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  Gift,
  Heart,
  ListChecks,
  MapPin,
  Pin,
  ShoppingCart,
  Sprout,
  Star,
  Target,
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
import { serviceDay, tzOf } from "@/lib/kiosk/time";
import { nextBirthday } from "@/lib/kiosk/birthday";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz } from "@/lib/tz";
import { memberInk, memberTint } from "@/lib/kiosk/colors";
import { MemberAvatar, MemberStack } from "../Member";
import { Pressable } from "../Pressable";
import { KCard, KEmpty, KSectionHeader } from "../ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/* ─────────────────────────────────────────────────────────────────────────────
   TODAY (Harbor 3) — total transparency at a glance: what's happening today and who
   it's for (left), and where every person in the family is with their day (right),
   with dinner, the lists, the next countdown and notes underneath.
   ──────────────────────────────────────────────────────────────────────────── */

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

function buildAgenda(events: KioskEvent[], dayKey: string, tz: string, nowMin: number | null, members: Member[], byId: Map<string, Member>) {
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

function untilLabel(min: number): string {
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
  onOpenMember,
  onOpenCalendar,
  onOpenLists,
}: {
  kiosk: Kiosk;
  now: number;
  members: Member[];
  byId: Map<string, Member>;
  filter: string | null;
  onOpenMember: (m: Member) => void;
  onOpenCalendar: () => void;
  onOpenLists: () => void;
}) {
  const state = kiosk.state as KioskState;
  const snap = state.snapshot;
  const tz = tzOf(state);
  const today = serviceDay(state);
  const nowMin = minutesIntoDayInTz(now, tz);
  // The calendar's "today" is the family's date now (the economy's service day can freeze on a
  // suspect clock; events shouldn't).
  const todayKey = dayKeyInTz(now, tz);
  const tomorrowKey = dayKeyInTz(now + 86_400_000 + 3_600_000, tz); // +25h clears DST days

  const agenda = useMemo(
    () => buildAgenda(snap.events ?? [], todayKey, tz, nowMin, members, byId),
    [snap.events, todayKey, tz, nowMin, members, byId],
  );
  const tomorrow = useMemo(
    () => buildAgenda(snap.events ?? [], tomorrowKey, tz, null, members, byId),
    [snap.events, tomorrowKey, tz, members, byId],
  );

  const keep = (it: AgendaItem) => !filter || eventInvolves(it.e, it.who, filter);
  const allDay = agenda.allDay.filter(keep);
  const timed = agenda.timed.filter(keep);
  const tomorrowItems = [...tomorrow.allDay, ...tomorrow.timed].filter(keep).slice(0, 3);
  const filtered = filter ? byId.get(filter) ?? null : null;

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,58fr)_minmax(0,42fr)] grid-rows-[minmax(0,1fr)_auto] gap-4 p-4">
      {/* ── The day's schedule ─────────────────────────────────────────────── */}
      <KCard className="flex min-h-0 flex-col rounded-2xl">
        <div className="px-5 pb-3 pt-4">
          <KSectionHeader
            title={filtered ? `${firstName(filtered.name)}'s day` : "Today"}
            count={allDay.length + timed.length || null}
            icon={CalendarDays}
            right={
              <Pressable
                haptics
                onClick={onOpenCalendar}
                className="kiosk-tap flex items-center gap-1 rounded-xl px-3 text-sm font-semibold text-kwater hover:bg-kraise/70"
              >
                Calendar <ChevronRight className="h-4 w-4" />
              </Pressable>
            }
          />
          {allDay.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {allDay.map((it) => (
                <AllDayChip key={it.o.key} item={it} />
              ))}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {timed.length === 0 && allDay.length === 0 ? (
            <KEmpty
              icon={CalendarDays}
              title={filtered ? `Nothing on ${firstName(filtered.name)}'s calendar today` : "Nothing on the calendar today"}
              hint="Add events from the Harbor app — they show up here right away."
            />
          ) : timed.length === 0 ? (
            <p className="px-3 py-4 text-[15px] text-kmute">No timed events today.</p>
          ) : (
            <ol className="space-y-1.5">
              {timed.map((it) => (
                <AgendaRow key={it.o.key} item={it} tz={tz} nowMin={nowMin} />
              ))}
            </ol>
          )}

          <div className="mx-2 mt-4 border-t border-kline/60 pt-3">
            <p className="px-1 text-xs font-bold uppercase tracking-[0.14em] text-kmute">Tomorrow</p>
            {tomorrowItems.length === 0 ? (
              <p className="px-1 py-2 text-[15px] text-kmute">Nothing planned yet.</p>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {tomorrowItems.map((it) => (
                  <li key={it.o.key} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                    <span className="w-[76px] shrink-0 text-[15px] font-semibold tabular-nums text-kmute">
                      {it.span ? formatTimeInTz(it.o.startMs, tz) : "All day"}
                    </span>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(it) }} />
                    <span className="min-w-0 flex-1 truncate text-[16px] font-medium text-ktext">{wallTitle(it.e)}</span>
                    <MemberStack members={it.who} size={24} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </KCard>

      {/* ── The family ─────────────────────────────────────────────────────── */}
      <KCard className="flex min-h-0 flex-col rounded-2xl">
          <div className="px-5 pb-2 pt-4">
            <KSectionHeader title="Family" icon={Users} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {members.length === 0 ? (
              <KEmpty icon={Users} title="No one here yet" hint="Add your family in the Harbor app." />
            ) : (
              <ul className="space-y-0.5">
                {members.map((m) => (
                  <MemberRow
                    key={m.id}
                    member={m}
                    state={state}
                    timed={agenda.timed}
                    tz={tz}
                    dim={!!filter && filter !== m.id}
                    focus={filter === m.id}
                    onOpen={() => onOpenMember(m)}
                  />
                ))}
              </ul>
            )}
          </div>
      </KCard>

      {/* ── The house: dinner, lists, countdowns, notes ───────────────────── */}
      <HouseTiles state={state} today={today} tz={tz} now={now} onOpenLists={onOpenLists} />
    </div>
  );
}

function colorOf(it: AgendaItem): string {
  if (it.who.length === 1) return it.who[0].color;
  return it.e.color || "var(--k-water)";
}

function AllDayChip({ item }: { item: AgendaItem }) {
  const c = colorOf(item);
  return (
    <span
      className="inline-flex max-w-full items-center gap-2 rounded-full py-1.5 pl-2.5 pr-3.5 text-[15px] font-semibold text-ktext"
      style={{ background: memberTint(c, 16), boxShadow: `inset 0 0 0 1px ${memberTint(c, 40)}` }}
    >
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c }} />
      <span className="truncate">{wallTitle(item.e)}</span>
      {item.who.length > 0 && <span className="shrink-0 font-medium text-kmute">· {item.who.map((m) => firstName(m.name)).join(", ")}</span>}
    </span>
  );
}

function AgendaRow({ item, tz, nowMin }: { item: AgendaItem; tz: string; nowMin: number }) {
  const { o, e, who, span, phase } = item;
  const c = colorOf(item);
  const start = formatTimeInTz(o.startMs, tz);
  const endLabel = o.endMs > o.startMs && o.endKey === o.startKey ? formatTimeInTz(o.endMs, tz) : null;
  const whoText = who.length ? who.map((m) => firstName(m.name)).join(", ") : e.person_label || "Everyone";
  return (
    <li
      className={cn(
        "relative flex items-center gap-3.5 rounded-2xl px-3 py-3 transition-opacity",
        phase === "past" && "opacity-45",
        phase === "now" && "bg-kraise/70",
      )}
      style={phase === "now" ? { boxShadow: `inset 0 0 0 1.5px ${memberTint(c, 55)}` } : undefined}
    >
      <div className="w-[84px] shrink-0 text-right">
        <p className="text-[18px] font-bold leading-tight tabular-nums text-ktext">{start}</p>
        {endLabel && <p className="mt-0.5 text-[13px] font-medium tabular-nums text-kmute">{endLabel}</p>}
      </div>
      <span className="w-1.5 self-stretch rounded-full" style={{ background: c }} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-display text-[21px] font-semibold leading-tight text-ktext">{wallTitle(e)}</p>
          {phase === "now" && (
            <span className="shrink-0 rounded-full bg-kwater px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-konwater">
              Now
            </span>
          )}
          {phase === "next" && span && span.start - nowMin <= 180 && (
            <span className="shrink-0 rounded-full bg-kraise px-2 py-0.5 text-[12px] font-semibold text-kmute">
              {untilLabel(span.start - nowMin)}
            </span>
          )}
        </div>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[15px] text-kmute">
          <span className="truncate font-medium" style={who.length === 1 ? { color: memberInk(who[0].color, 58) } : undefined}>
            {whoText}
          </span>
          {e.location && !e.is_private && (
            <>
              <span aria-hidden>·</span>
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{e.location}</span>
            </>
          )}
        </p>
      </div>
      <MemberStack members={who} size={34} max={3} />
    </li>
  );
}

function MemberRow({
  member,
  state,
  timed,
  tz,
  dim,
  focus,
  onOpen,
}: {
  member: Member;
  state: KioskState;
  timed: AgendaItem[];
  tz: string;
  dim: boolean;
  focus: boolean;
  onOpen: () => void;
}) {
  const isKid = member.kind === "child";
  const cs = isKid ? childDayStatus(state, member.id) : null;
  const ps = !isKid ? personDayStatus(state, member.id) : null;
  const total = cs?.total ?? ps?.total ?? 0;
  const done = cs?.done ?? ps?.done ?? 0;
  const pct = total > 0 ? done / total : null;
  const nextEvent = timed.find((it) => it.phase !== "past" && it.who.some((w) => w.id === member.id));

  let line: { text: string; tone: "good" | "warn" | "calm" | "mute" | "plain" } = { text: "Nothing due today", tone: "mute" };
  if (cs) {
    if (cs.state === "anchor") line = { text: "Taking a calm moment", tone: "calm" };
    else if (cs.state === "reset") line = { text: "On a reset day", tone: "warn" };
    else if (cs.state === "done") line = { text: "All done today", tone: "good" };
    else if (cs.state === "upcoming")
      line = { text: `${cs.routineName ?? "Routine"} ${cs.opensLabel ?? "opens later"}`, tone: "mute" };
    else if (cs.state === "active")
      line = {
        text: `${cs.routineName ?? "Today"} · ${cs.done} of ${cs.total}${cs.nextLabel ? ` · next: ${cs.nextLabel}` : ""}`,
        tone: "plain",
      };
  } else if (ps) {
    if (ps.state === "done") line = { text: `${ps.routineName ?? "Routine"} done`, tone: "good" };
    else if (ps.state === "active")
      line = { text: `${ps.routineName ?? "Routine"} · ${ps.done} of ${ps.total}${ps.nextLabel ? ` · next: ${ps.nextLabel}` : ""}`, tone: "plain" };
    else line = { text: member.role === "caregiver" ? "Caregiver" : member.role === "sibling" ? "Big sibling" : "Grown-up", tone: "mute" };
  }

  const StatusIcon: LucideIcon | null = line.tone === "good" ? Check : line.tone === "calm" ? Heart : line.tone === "warn" ? Sprout : null;
  return (
    <li>
      <Pressable
        haptics
        fx="navigate-in"
        onClick={onOpen}
        aria-label={`${member.name} — ${line.text}`}
        className={cn(
          "kiosk-tap flex w-full items-center gap-3.5 rounded-2xl px-3 py-2 text-left transition",
          dim ? "opacity-45" : "hover:bg-kraise/60",
          focus && "bg-kraise/70",
        )}
      >
        <MemberAvatar member={member} size={50} progress={pct} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-display text-[19px] font-bold leading-6 text-ktext">{member.name}</p>
            {isKid && (
              <span className="flex shrink-0 items-center gap-1 text-kbeacon">
                <Star className="h-4 w-4 fill-current" />
                <span className="text-[15px] font-bold tabular-nums">{state.points[member.id] ?? 0}</span>
              </span>
            )}
          </div>
          <p
            className={cn(
              "flex items-center gap-1.5 truncate text-[15px] leading-5",
              line.tone === "good" && "font-semibold text-kgood",
              line.tone === "warn" && "font-semibold text-kwarn",
              line.tone === "calm" && "font-semibold text-violet-500",
              line.tone === "mute" && "text-kmute",
              line.tone === "plain" && "text-ktext/85",
            )}
          >
            {StatusIcon && <StatusIcon className="h-4 w-4 shrink-0" strokeWidth={2.6} />}
            <span className="truncate">{line.text}</span>
          </p>
          {nextEvent && nextEvent.span && (
            <p className="truncate text-[14px] leading-5 text-kmute">
              <span className="font-semibold tabular-nums" style={{ color: memberInk(member.color, 55) }}>
                {formatTimeInTz(nextEvent.o.startMs, tz)}
              </span>{" "}
              {wallTitle(nextEvent.e)}
            </p>
          )}
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-ksubtle" />
      </Pressable>
    </li>
  );
}

/* ── House tiles: dinner, lists, countdown, notes ─────────────────────────── */

function HouseTiles({
  state,
  today,
  tz,
  now,
  onOpenLists,
}: {
  state: KioskState;
  today: string;
  tz: string;
  now: number;
  onOpenLists: () => void;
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
    <div className="col-span-2 grid grid-cols-4 gap-3">
      <Tile icon={UtensilsCrossed} label="Dinner tonight">
        {dinner ? (
          <p className="line-clamp-2 font-display text-[19px] font-bold leading-snug text-ktext">
            {dinner.emoji ? `${dinner.emoji} ` : ""}
            {dinner.title}
          </p>
        ) : (
          <p className="text-[15px] text-kmute">Not planned yet</p>
        )}
      </Tile>

      <Tile icon={ShoppingCart} label="Groceries" onClick={onOpenLists} count={groceries.length || null}>
        {groceries.length ? (
          <p className="line-clamp-2 text-[15px] font-medium leading-snug text-ktext">
            {groceries
              .slice(0, 4)
              .map((g) => g.name)
              .join(" · ")}
          </p>
        ) : (
          <p className="text-[15px] text-kmute">{todos.length ? `${todos.length} to-do${todos.length === 1 ? "" : "s"} left` : "All caught up"}</p>
        )}
      </Tile>

      {countdown ? (
        <Tile icon={Gift} label="Counting down" tone="beacon">
          <p className="truncate text-[15px] font-medium text-ktext">
            <span className="font-display text-[22px] font-bold tabular-nums text-kbeacon">
              {countdown.days === 0 ? "Today!" : countdown.days}
            </span>{" "}
            {countdown.days === 0 ? countdown.title : `${countdown.days === 1 ? "sleep" : "sleeps"} · ${countdown.title}`}
          </p>
        </Tile>
      ) : goalOn ? (
        <GoalTile label={goal!.label!} target={goal!.target!} current={goalNow} />
      ) : (
        <Tile icon={ListChecks} label="To-do" onClick={onOpenLists} count={todos.length || null}>
          <p className="line-clamp-2 text-[15px] text-ktext">
            {todos.length ? todos.slice(0, 3).map((t) => t.name).join(" · ") : <span className="text-kmute">Nothing on the list</span>}
          </p>
        </Tile>
      )}

      {due.length > 0 ? (
        <Tile icon={Bell} label="Don't forget" tone="warn">
          <p className="line-clamp-2 text-[15px] font-medium leading-snug text-ktext">{due.map((r) => r.title).join(" · ")}</p>
        </Tile>
      ) : note ? (
        <Tile icon={Pin} label={note.author_label ? `From ${note.author_label}` : "Family note"}>
          <p className="line-clamp-2 text-[15px] leading-snug text-ktext">
            {note.emoji ? `${note.emoji} ` : ""}
            {note.body}
          </p>
        </Tile>
      ) : goalOn && countdown ? (
        <GoalTile label={goal!.label!} target={goal!.target!} current={goalNow} />
      ) : (
        <Tile icon={Pin} label="Family note">
          <p className="text-[15px] text-kmute">Leave a note from the Harbor app.</p>
        </Tile>
      )}
    </div>
  );
}

function GoalTile({ label, target, current }: { label: string; target: number; current: number }) {
  const pct = Math.min(100, Math.round((current / Math.max(1, target)) * 100));
  return (
    <Tile icon={Target} label="Family goal">
      <p className="truncate text-[15px] font-semibold text-ktext">{label}</p>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-kraise">
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--k-good)" }} />
        </div>
        <span className="text-[13px] font-bold tabular-nums text-kmute">
          {Math.min(current, target)}/{target}
        </span>
      </div>
    </Tile>
  );
}

function Tile({
  icon: Icon,
  label,
  count,
  tone,
  onClick,
  children,
}: {
  icon: LucideIcon;
  label: string;
  count?: number | null;
  tone?: "beacon" | "warn";
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const head = (
    <p
      className={cn(
        "flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.12em]",
        tone === "beacon" ? "text-kbeacon" : tone === "warn" ? "text-kwarn" : "text-kmute",
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="truncate">{label}</span>
      {count != null && <span className="ml-auto rounded-full bg-kraise px-2 text-[12px] tabular-nums tracking-normal text-ktext">{count}</span>}
    </p>
  );
  const body = <div className="mt-2 min-w-0">{children}</div>;
  if (onClick) {
    return (
      <Pressable haptics onClick={onClick} className="kiosk-tap mat-obsidian min-h-[100px] min-w-0 rounded-2xl p-4 text-left transition hover:brightness-[1.02]">
        {head}
        {body}
      </Pressable>
    );
  }
  return (
    <KCard className="min-h-[100px] min-w-0 rounded-2xl p-4">
      {head}
      {body}
    </KCard>
  );
}
