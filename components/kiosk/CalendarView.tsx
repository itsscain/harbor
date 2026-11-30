"use client";

import { useMemo, useRef, useState, useEffect, type ReactNode } from "react";
import { MapPin, ChevronLeft, ChevronRight, Repeat, User, Flag, Volume2, Cloud, CalendarDays } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import { eventsForDay, eventsTouchingDay, occursOn, formatEventTime } from "@/lib/kiosk/calendar";
import { tzFromSettings, dayKeyInTz, minutesIntoDayInTz } from "@/lib/tz";
import { memberTint } from "@/lib/kiosk/colors";
import type { KioskEvent } from "@/lib/kiosk/types";
import { eventInvolves, eventMembers, type Member } from "@/lib/members";
import { speak } from "@/lib/kiosk/feedback";
import { MemberAvatar, MemberStack } from "./Member";
import { KButton, KEmpty, KIconButton, KSegmented, KSheet } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;
type View = "day" | "week" | "month" | "agenda";

function startOfDay(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function startOfWeek(d: Date) { return addDays(startOfDay(d), -d.getDay()); }
function sameDate(a: Date, b: Date) { return a.toDateString() === b.toDateString(); }
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOUR_H = 64;

function fmtHour(h: number) {
  const am = h < 12 || h === 24;
  const hr = ((h + 11) % 12) + 1;
  return `${hr} ${am ? "AM" : "PM"}`;
}

function isAllDayish(e: KioskEvent, tz: string): boolean {
  if (e.all_day) return true;
  const end = e.ends_at ? new Date(e.ends_at) : null;
  return !!end && dayKeyInTz(new Date(e.starts_at), tz) !== dayKeyInTz(end, tz);
}

function eventMinutes(e: KioskEvent, tz: string): { start: number; end: number } {
  const s = new Date(e.starts_at);
  const start = minutesIntoDayInTz(s, tz);
  let end = start + 60;
  if (e.ends_at) {
    const en = new Date(e.ends_at);
    end = dayKeyInTz(s, tz) === dayKeyInTz(en, tz) ? minutesIntoDayInTz(en, tz) : 24 * 60;
  }
  return { start, end: Math.max(end, start + 30) };
}

type Laid = { e: KioskEvent; start: number; end: number; col: number; cols: number };

function layoutDay(events: KioskEvent[], tz: string): Laid[] {
  const items = events
    .filter((e) => !isAllDayish(e, tz))
    .map((e) => ({ e, ...eventMinutes(e, tz), col: 0, cols: 1 }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Laid[] = [];
  let cluster: Laid[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const colEnds: number[] = [];
    for (const it of cluster) {
      let placed = false;
      for (let c = 0; c < colEnds.length; c++) {
        if (it.start >= colEnds[c]) { it.col = c; colEnds[c] = it.end; placed = true; break; }
      }
      if (!placed) { it.col = colEnds.length; colEnds.push(it.end); }
    }
    for (const it of cluster) { it.cols = colEnds.length; out.push(it); }
    cluster = []; clusterEnd = -1;
  };
  for (const it of items) {
    if (cluster.length && it.start >= clusterEnd) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  if (cluster.length) flush();
  return out;
}

/** How an event reads on the wall: its people and its color (one person → their color). */
type Look = { who: Member[]; color: string };

/** CALENDAR (Harbor 3, P1) — Day / Week / Month / Schedule inside the wall shell; the
 *  person filter lives in the top bar. Read-only on the wall: events are added in the app. */
export function CalendarView({
  kiosk,
  members,
  byId,
  filter,
}: {
  kiosk: Kiosk;
  members: Member[];
  byId: Map<string, Member>;
  filter: string | null;
}) {
  const snap = kiosk.state?.snapshot;
  const tz = tzFromSettings((snap?.household?.settings ?? null) as Record<string, unknown> | null);
  const events = useMemo(() => snap?.events ?? [], [snap]);
  const looks = useMemo(() => {
    const m = new Map<string, Look>();
    for (const e of events) {
      const who = eventMembers(e, members, byId);
      m.set(e.id, { who, color: who.length === 1 ? who[0].color : e.color || "var(--k-water)" });
    }
    return m;
  }, [events, members, byId]);
  const lookOf = (e: KioskEvent): Look => looks.get(e.id) ?? { who: [], color: "var(--k-water)" };
  const keep = (e: KioskEvent) => !filter || eventInvolves(e, lookOf(e).who, filter);

  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [selected, setSelected] = useState<KioskEvent | null>(null);
  // If a sync removes the open event, close the detail so it never shows stale data.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (selected && !events.some((e) => e.id === selected.id)) setSelected(null);
  }, [events, selected]);

  const dayEvents = (d: Date): KioskEvent[] => eventsForDay(events, d, tz).filter(keep);
  // Month cells list everything on the day, multi-day events included.
  const monthEvents = (d: Date): KioskEvent[] => eventsTouchingDay(events, d, tz).filter(keep);
  const allDayFor = (d: Date): KioskEvent[] => {
    const day = dayKeyInTz(d, tz);
    return events.filter((e) => {
      if (!keep(e) || !isAllDayish(e, tz)) return false;
      const s = dayKeyInTz(new Date(e.starts_at), tz);
      // An end at midnight belongs to the day before (all-day events end at the next 00:00).
      const en = e.ends_at ? dayKeyInTz(new Date(Date.parse(e.ends_at) - 1), tz) : s;
      return (day >= s && day <= en) || occursOn(e, d, tz);
    });
  };

  function shift(dir: number) {
    if (view === "month") { const x = new Date(anchor); x.setMonth(x.getMonth() + dir); setAnchor(startOfDay(x)); }
    else if (view === "week") setAnchor(addDays(anchor, dir * 7));
    else setAnchor(addDays(anchor, dir));
  }

  const title =
    view === "month"
      ? anchor.toLocaleDateString("en-US", { month: "long", year: "numeric" })
      : view === "week"
        ? `${startOfWeek(anchor).toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${addDays(startOfWeek(anchor), 6).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
        : view === "day"
          ? anchor.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
          : "Coming up";

  const weekDays = useMemo(() => {
    const s = startOfWeek(anchor);
    return Array.from({ length: 7 }, (_, i) => addDays(s, i));
  }, [anchor]);
  const isNow = sameDate(anchor, new Date());
  const sel = selected ? lookOf(selected) : null;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-center gap-2">
          {view !== "agenda" && (
            <>
              <KIconButton size="sm" onClick={() => shift(-1)} aria-label="Previous">
                <ChevronLeft className="h-5 w-5" />
              </KIconButton>
              <KIconButton size="sm" onClick={() => shift(1)} aria-label="Next">
                <ChevronRight className="h-5 w-5" />
              </KIconButton>
            </>
          )}
          <h1 className="ml-1 truncate font-display text-[24px] font-bold tracking-tight text-ktext">{title}</h1>
          {view !== "agenda" && !isNow && (
            <KButton size="sm" variant="tonal" className="ml-1" onClick={() => setAnchor(startOfDay(new Date()))}>
              Today
            </KButton>
          )}
        </div>
        <KSegmented<View>
          label="Calendar view"
          value={view}
          onChange={setView}
          items={[
            { key: "day", label: "Day" },
            { key: "week", label: "Week" },
            { key: "month", label: "Month" },
            { key: "agenda", label: "Schedule" },
          ]}
        />
      </div>

      <main className="min-h-0 flex-1 overflow-hidden px-4 pb-4 pt-1">
        {view === "agenda" && (
          <div className="mx-auto h-full max-w-3xl overflow-y-auto">
            <AgendaView events={events} keep={keep} lookOf={lookOf} tz={tz} onOpen={setSelected} />
          </div>
        )}
        {view === "day" && (
          <TimeGrid days={[anchor]} dayEvents={dayEvents} allDayFor={allDayFor} lookOf={lookOf} tz={tz} onOpen={setSelected} />
        )}
        {view === "week" && (
          <TimeGrid days={weekDays} dayEvents={dayEvents} allDayFor={allDayFor} lookOf={lookOf} tz={tz} onOpen={setSelected} onPickDay={(d) => { setAnchor(d); setView("day"); }} />
        )}
        {view === "month" && (
          <MonthGrid anchor={anchor} dayEvents={monthEvents} lookOf={lookOf} onPickDay={(d) => { setAnchor(d); setView("day"); }} />
        )}
      </main>

      {selected && sel && <EventDetail event={selected} look={sel} tz={tz} onClose={() => setSelected(null)} />}
    </div>
  );
}

function TimeGrid({
  days,
  dayEvents,
  allDayFor,
  lookOf,
  tz,
  onOpen,
  onPickDay,
}: {
  days: Date[];
  dayEvents: (d: Date) => KioskEvent[];
  allDayFor: (d: Date) => KioskEvent[];
  lookOf: (e: KioskEvent) => Look;
  tz: string;
  onOpen?: (e: KioskEvent) => void;
  onPickDay?: (d: Date) => void;
}) {
  const now = new Date();
  const today = startOfDay(now);

  const { from, to } = useMemo(() => {
    let lo = 8, hi = 18;
    for (const d of days) {
      for (const e of dayEvents(d)) {
        if (isAllDayish(e, tz)) continue;
        const { start, end } = eventMinutes(e, tz);
        lo = Math.min(lo, Math.floor(start / 60));
        hi = Math.max(hi, Math.ceil(end / 60));
      }
    }
    return { from: Math.max(0, Math.min(lo, 7)), to: Math.min(24, Math.max(hi, 20)) };
  }, [days, dayEvents, tz]);

  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const gridHeight = (to - from) * HOUR_H;

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    // Reveal events even when they're earlier than "now": anchor the scroll to the
    // earliest event of the shown days (or now, whichever is earlier).
    let earliest = Infinity;
    for (const d of days) {
      for (const e of dayEvents(d)) {
        if (isAllDayish(e, tz)) continue;
        earliest = Math.min(earliest, eventMinutes(e, tz).start);
      }
    }
    const target = Number.isFinite(earliest) ? Math.min(nowMin, earliest) : nowMin;
    const y = ((target - from * 60) / 60) * HOUR_H - 40;
    el.scrollTop = Math.max(0, y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const hasAllDay = days.some((d) => allDayFor(d).length > 0);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60">
      {/* Day headers */}
      <div className="flex border-b border-kline/60" style={{ paddingRight: 6 }}>
        <div className="w-14 shrink-0" />
        {days.map((d) => {
          const isToday = sameDate(d, today);
          return (
            <button
              key={d.toISOString()}
              onClick={() => onPickDay?.(d)}
              className={cn("flex flex-1 items-center justify-center gap-2 py-2.5 transition", onPickDay && "hover:bg-kraise/60")}
            >
              <span className={cn("text-[13px] font-bold uppercase tracking-wide", isToday ? "text-kwater" : "text-kmute")}>{DOW[d.getDay()]}</span>
              <span
                className={cn(
                  "flex h-9 min-w-9 items-center justify-center rounded-full px-2 font-display text-xl font-bold tabular-nums",
                  isToday ? "bg-kwater text-konwater" : "text-ktext",
                )}
              >
                {d.getDate()}
              </span>
            </button>
          );
        })}
      </div>

      {/* All-day / multi-day row */}
      {hasAllDay && (
        <div className="flex border-b border-kline/60 bg-kraise/40" style={{ paddingRight: 6 }}>
          <div className="flex w-14 shrink-0 items-center justify-end pr-2 text-[11px] font-bold uppercase text-kmute">All day</div>
          {days.map((d) => (
            <div key={d.toISOString()} className="min-w-0 flex-1 space-y-1 px-1 py-1.5">
              {allDayFor(d).map((e) => {
                const { color } = lookOf(e);
                return (
                  <button
                    key={e.id}
                    onClick={() => onOpen?.(e)}
                    className="block w-full truncate rounded-md px-2 py-1 text-left text-[13px] font-semibold text-ktext"
                    style={{ background: memberTint(color, 22), borderLeft: `3px solid ${color}` }}
                  >
                    {e.emoji ? `${e.emoji} ` : ""}{e.title}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* Scrollable time grid */}
      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="flex" style={{ height: gridHeight, paddingRight: 6 }}>
          <div className="relative w-14 shrink-0">
            {hours.map((h, i) => (
              <div key={h} className="absolute right-2 -translate-y-1/2 text-[12px] font-semibold text-kmute" style={{ top: i * HOUR_H }}>
                {i === 0 ? "" : fmtHour(h)}
              </div>
            ))}
          </div>

          {days.map((d) => {
            const laid = layoutDay(dayEvents(d), tz);
            const isToday = sameDate(d, today);
            const nowMin = now.getHours() * 60 + now.getMinutes();
            const nowTop = ((nowMin - from * 60) / 60) * HOUR_H;
            const showNow = isToday && nowMin >= from * 60 && nowMin <= to * 60;
            return (
              <div key={d.toISOString()} className={cn("relative min-w-0 flex-1 border-l border-kline-soft", isToday && "bg-kwater/[0.04]")}>
                {hours.map((h, i) => (
                  <div key={h} className="absolute inset-x-0 border-t border-kline-soft" style={{ top: i * HOUR_H }} />
                ))}

                {laid.map(({ e, start, end, col, cols }) => {
                  const { color, who } = lookOf(e);
                  const top = ((start - from * 60) / 60) * HOUR_H;
                  const height = Math.max(28, ((end - start) / 60) * HOUR_H - 2);
                  const widthPct = 100 / cols;
                  const tall = height >= 50;
                  return (
                    <button
                      key={e.id}
                      onClick={() => onOpen?.(e)}
                      className="absolute overflow-hidden rounded-lg px-2 py-1 text-left transition active:scale-[0.98]"
                      style={{
                        top,
                        height,
                        left: `calc(${col * widthPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        background: memberTint(color, 20),
                        borderLeft: `4px solid ${color}`,
                      }}
                    >
                      <span className="block truncate text-[14px] font-bold leading-tight text-ktext">
                        {e.emoji ? `${e.emoji} ` : ""}{e.title}
                      </span>
                      {tall && (
                        <span className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] leading-tight text-kmute">
                          {formatEventTime(e, tz)}
                          {who.length > 0 && days.length === 1 && <span>· {who.map((m) => m.name).join(", ")}</span>}
                        </span>
                      )}
                    </button>
                  );
                })}

                {showNow && (
                  <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: nowTop }}>
                    <div className="relative h-0 border-t-2 border-red-500">
                      <span className="absolute -left-1 -top-[5px] h-2.5 w-2.5 rounded-full bg-red-500" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function EventRow({ event, look, tz, onOpen }: { event: KioskEvent; look: Look; tz: string; onOpen: (e: KioskEvent) => void }) {
  return (
    <button
      onClick={() => onOpen(event)}
      className="flex w-full items-center gap-4 rounded-2xl bg-kpanel p-4 text-left shadow-k ring-1 ring-kline/60 transition active:scale-[0.99]"
    >
      <span className="w-1.5 self-stretch rounded-full" style={{ background: look.color }} />
      <div className="w-[84px] shrink-0">
        <p className="text-[16px] font-bold tabular-nums text-ktext">{formatEventTime(event, tz)}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-[19px] font-bold text-ktext">
          {event.emoji ? `${event.emoji} ` : ""}
          {event.title}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-[14px] text-kmute">
          <span>{look.who.length ? look.who.map((m) => m.name).join(", ") : event.person_label || "Everyone"}</span>
          {event.location && (
            <span className="inline-flex items-center gap-1">
              · <MapPin className="h-3.5 w-3.5" /> {event.location}
            </span>
          )}
        </p>
      </div>
      <MemberStack members={look.who} size={32} />
    </button>
  );
}

function AgendaView({
  events,
  keep,
  lookOf,
  tz,
  onOpen,
}: {
  events: KioskEvent[];
  keep: (e: KioskEvent) => boolean;
  lookOf: (e: KioskEvent) => Look;
  tz: string;
  onOpen: (e: KioskEvent) => void;
}) {
  const base = startOfDay(new Date());
  const days: { date: Date; evs: KioskEvent[] }[] = [];
  for (let i = 0; i < 21; i++) {
    const d = addDays(base, i);
    const evs = eventsForDay(events, d, tz).filter(keep);
    if (evs.length) days.push({ date: d, evs });
  }
  if (days.length === 0) {
    return <KEmpty icon={CalendarDays} title="Nothing scheduled" hint="The next three weeks are clear." />;
  }
  return (
    <div className="space-y-5 pb-4">
      {days.map(({ date, evs }) => (
        <div key={date.toISOString()}>
          <p className="mb-2 px-1 text-[13px] font-bold uppercase tracking-[0.12em] text-kmute">
            {sameDate(date, base) ? "Today · " : sameDate(date, addDays(base, 1)) ? "Tomorrow · " : ""}
            {date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
          </p>
          <div className="space-y-2">
            {evs.map((e) => <EventRow key={e.id} event={e} look={lookOf(e)} tz={tz} onOpen={onOpen} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

function MonthGrid({
  anchor,
  dayEvents,
  lookOf,
  onPickDay,
}: {
  anchor: Date;
  dayEvents: (d: Date) => KioskEvent[];
  lookOf: (e: KioskEvent) => Look;
  onPickDay: (d: Date) => void;
}) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = addDays(startOfDay(first), -first.getDay());
  const today = startOfDay(new Date()).getTime();
  const month = anchor.getMonth();
  // Only as many weeks as the month needs (5 or 6), so each row gets more room.
  const weeks = Math.ceil((first.getDay() + new Date(anchor.getFullYear(), month + 1, 0).getDate()) / 7);
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60">
      <div className="grid grid-cols-7 border-b border-kline/60 text-center text-[13px] font-bold uppercase tracking-wide text-kmute">
        {DOW.map((d) => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7" style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {Array.from({ length: weeks * 7 }).map((_, i) => {
          const d = addDays(gridStart, i);
          const evs = dayEvents(d);
          const inMonth = d.getMonth() === month;
          const isToday = d.getTime() === today;
          return (
            <button
              key={i}
              onClick={() => onPickDay(d)}
              className={cn(
                "flex min-h-0 flex-col overflow-hidden border-b border-r border-kline-soft p-1.5 text-left transition hover:bg-kraise/50",
                !inMonth && "bg-kraise/25",
              )}
            >
              <span
                className={cn(
                  "mb-1 flex h-7 min-w-7 items-center justify-center self-start rounded-full px-1.5 text-[14px] font-bold tabular-nums",
                  isToday ? "bg-kwater text-konwater" : inMonth ? "text-ktext" : "text-ksubtle",
                )}
              >
                {d.getDate()}
              </span>
              <div className="min-h-0 space-y-0.5 overflow-hidden">
                {evs.slice(0, 3).map((e) => {
                  const { color } = lookOf(e);
                  return (
                    <span
                      key={e.id}
                      className="block truncate rounded px-1.5 py-0.5 text-[12px] font-semibold leading-tight text-ktext"
                      style={{ background: memberTint(color, 20) }}
                    >
                      {e.title}
                    </span>
                  );
                })}
                {evs.length > 3 && <span className="block px-1.5 text-[11px] font-bold text-kmute">+{evs.length - 3} more</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function recurrenceLabel(rule: string): string | null {
  if (!rule) return null;
  if (rule === "daily") return "Repeats every day";
  if (rule === "weekdays") return "Every weekday";
  if (rule === "weekly" || rule.startsWith("weekly:")) return "Repeats weekly";
  if (rule === "monthly") return "Repeats monthly";
  return "Repeats";
}

/** Tap any event to see the full picture. Read aloud only on request (the speaker). */
function EventDetail({ event, look, tz, onClose }: { event: KioskEvent; look: Look; tz: string; onClose: () => void }) {
  const dateStr = new Date(event.starts_at).toLocaleDateString("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" });
  const allDay = isAllDayish(event, tz);
  const timeStr = allDay ? "All day" : formatEventTime(event, tz);
  const recurrence = recurrenceLabel(event.recurrence_rule ?? "");
  const spoken =
    `${event.title}. ${dateStr}. ${timeStr}.` +
    (look.who.length ? ` ${look.who.map((m) => m.name).join(" and ")}.` : event.person_label ? ` ${event.person_label}.` : "") +
    (event.location ? ` At ${event.location}.` : "") +
    (event.responsible_label ? ` ${event.responsible_label}.` : "");

  const rows: { key: string; node: ReactNode }[] = [];
  if (look.who.length)
    rows.push({
      key: "who",
      node: (
        <span className="flex flex-wrap items-center gap-2">
          {look.who.map((m) => (
            <span key={m.id} className="inline-flex items-center gap-1.5">
              <MemberAvatar member={m} size={26} /> {m.name}
            </span>
          ))}
        </span>
      ),
    });
  if (event.person_label && !look.who.some((m) => m.name === event.person_label))
    rows.push({ key: "person", node: (<><User className="h-4 w-4 text-kmute" /><span>{event.person_label}</span></>) });
  if (event.location) rows.push({ key: "loc", node: (<><MapPin className="h-4 w-4 text-kmute" /><span>{event.location}</span></>) });
  if (event.responsible_label) rows.push({ key: "resp", node: (<><Flag className="h-4 w-4 text-kmute" /><span>{event.responsible_label}</span></>) });
  if (recurrence) rows.push({ key: "rec", node: (<><Repeat className="h-4 w-4 text-kmute" /><span>{recurrence}</span></>) });

  return (
    <KSheet
      onClose={onClose}
      accent={look.color}
      labelledBy="event-title"
      title={
        <div className="flex items-start gap-3">
          <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ background: look.color }} />
          <div className="min-w-0">
            <h2 id="event-title" className="break-words font-display text-2xl font-bold leading-tight text-ktext">
              {event.emoji ? `${event.emoji} ` : ""}
              {event.title}
            </h2>
            <p className="mt-1 text-[15px] font-semibold text-kwater">{dateStr} · {timeStr}</p>
            {event.google_event_id && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-kmute">
                <Cloud className="h-3.5 w-3.5" /> From Google Calendar
              </p>
            )}
          </div>
        </div>
      }
      footer={
        <>
          <KButton variant="tonal" onClick={() => speak(spoken)} aria-label="Read aloud">
            <Volume2 className="h-5 w-5 text-kwater" /> Read aloud
          </KButton>
          <KButton variant="primary" className="flex-1" onClick={onClose}>
            Done
          </KButton>
        </>
      }
    >
      {rows.length > 0 && (
        <div className="space-y-3 px-5 pb-5 pt-2">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center gap-2.5 text-[15px] text-ktext">
              {r.node}
            </div>
          ))}
        </div>
      )}
    </KSheet>
  );
}
