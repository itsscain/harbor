"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Cloud, Lock, MapPin, Repeat, StickyNote, Users, Volume2 } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskEvent } from "@/lib/kiosk/types";
import { eventInvolves, eventMembers, type Member } from "@/lib/members";
import { eventsInRange, ruleOf, spanOnDay, type Occurrence } from "@/lib/calendar/expand";
import { civil, dayNumOfKey, describeRRule, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz, tzFromSettings } from "@/lib/tz";
import { memberTint } from "@/lib/kiosk/colors";
import { speak } from "@/lib/kiosk/feedback";
import { MemberAvatar, MemberStack } from "./Member";
import { wallTitle } from "./wall/TodayView";
import { useNow } from "./wall/useNow";
import { KButton, KEmpty, KIconButton, KSegmented, KSheet } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;
type View = "day" | "week" | "month" | "agenda";
type Occ = Occurrence<KioskEvent>;
/** An occurrence as the wall draws it: its people and its color. */
type Item = { o: Occ; who: Member[]; color: string };

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOUR_H = 64;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const addDays = (key: string, n: number) => keyOfDay(dayNumOfKey(key) + n);
const weekStartOf = (key: string) => addDays(key, -weekdayOf(dayNumOfKey(key)));
/** Civil-date formatting for a YYYY-MM-DD key (no zone shifts). */
function fmtKey(key: string, opts: Intl.DateTimeFormatOptions): string {
  const c = civil(dayNumOfKey(key));
  return new Date(Date.UTC(c.y, c.m - 1, c.d, 12)).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
}
function fmtHour(h: number) {
  const am = h < 12 || h === 24;
  const hr = ((h + 11) % 12) + 1;
  return `${hr} ${am ? "AM" : "PM"}`;
}
/** Multi-day things (all-day, or timed across 24h+) ride the spanning bar row. */
const isBar = (o: Occ) => o.allDay || o.endMs - o.startMs >= 86_400_000;

/** CALENDAR (Harbor 3) — Day (a column per person), Week, Month and Schedule over every
 *  occurrence (repeats, skipped and moved dates included). The person filter lives in the top
 *  bar. Read-only on the wall: events are added and edited in the Harbor app. */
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
  const now = useNow(60_000);
  const todayKey = dayKeyInTz(now, tz);

  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(todayKey);
  const [selected, setSelected] = useState<Item | null>(null);

  const range = useMemo(() => {
    if (view === "day") return [anchor, anchor] as const;
    if (view === "week") {
      const s = weekStartOf(anchor);
      return [s, addDays(s, 6)] as const;
    }
    if (view === "month") {
      const c = civil(dayNumOfKey(anchor));
      const first = `${c.y}-${String(c.m).padStart(2, "0")}-01`;
      const gridStart = weekStartOf(first);
      const dim = new Date(Date.UTC(c.y, c.m, 0)).getUTCDate();
      const weeks = Math.ceil((weekdayOf(dayNumOfKey(first)) + dim) / 7);
      return [gridStart, addDays(gridStart, weeks * 7 - 1)] as const;
    }
    return [todayKey, addDays(todayKey, 30)] as const;
  }, [view, anchor, todayKey]);

  const items = useMemo<Item[]>(() => {
    return eventsInRange(events, range[0], range[1], tz)
      .map((o) => {
        const who = eventMembers(o.event, members, byId);
        return { o, who, color: who[0]?.color ?? o.event.color ?? "var(--k-water)" };
      })
      .filter((it) => !filter || eventInvolves(it.o.event, it.who, filter));
  }, [events, range, tz, members, byId, filter]);

  // If a sync removes the open event, close its sheet.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (selected && !events.some((e) => e.id === selected.o.event.id && !e.deleted_at)) setSelected(null);
  }, [events, selected]);

  function shift(dir: number) {
    if (view === "month") {
      const c = civil(dayNumOfKey(anchor));
      const m = c.m - 1 + dir;
      const y = c.y + Math.floor(m / 12);
      const mm = ((m % 12) + 12) % 12;
      setAnchor(`${y}-${String(mm + 1).padStart(2, "0")}-01`);
    } else setAnchor(addDays(anchor, view === "week" ? dir * 7 : dir));
  }

  const title =
    view === "month"
      ? `${MONTHS[civil(dayNumOfKey(anchor)).m - 1]} ${civil(dayNumOfKey(anchor)).y}`
      : view === "week"
        ? `${fmtKey(range[0], { month: "short", day: "numeric" })} – ${fmtKey(range[1], { month: "short", day: "numeric" })}`
        : view === "day"
          ? fmtKey(anchor, { weekday: "long", month: "long", day: "numeric" })
          : "Coming up";
  const showingToday =
    view === "agenda" || (view === "day" ? anchor === todayKey : todayKey >= range[0] && todayKey <= range[1]);
  // Per-person columns on Day when everyone's shown and the family fits.
  const personColumns = view === "day" && !filter && members.length > 1 && members.length <= 6;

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
          {!showingToday && (
            <KButton size="sm" variant="tonal" className="ml-1" onClick={() => setAnchor(todayKey)}>
              Today
            </KButton>
          )}
        </div>
        <KSegmented<View>
          label="Calendar view"
          value={view}
          onChange={(v) => {
            // Leaving Month (anchored on the 1st) for Day/Week lands on today.
            if (view === "month" && v !== "month") setAnchor(todayKey);
            setView(v);
          }}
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
            <ScheduleList items={items} todayKey={todayKey} tz={tz} onOpen={setSelected} />
          </div>
        )}
        {view === "week" && (
          <TimeGrid
            columns={Array.from({ length: 7 }, (_, i) => {
              const key = addDays(range[0], i);
              return { id: key, key, label: null, items: items.filter((it) => it.o.startKey <= key && it.o.endKey >= key) };
            })}
            barDays={Array.from({ length: 7 }, (_, i) => addDays(range[0], i))}
            barItems={items.filter((it) => isBar(it.o))}
            todayKey={todayKey}
            now={now}
            tz={tz}
            onOpen={setSelected}
            onPickDay={(k) => {
              setAnchor(k);
              setView("day");
            }}
          />
        )}
        {view === "day" && (
          <TimeGrid
            columns={
              personColumns
                ? [
                    ...(items.some((it) => it.who.length === 0)
                      ? [{ id: "everyone", key: anchor, label: { kind: "everyone" as const }, items: items.filter((it) => it.who.length === 0) }]
                      : []),
                    ...members.map((m) => ({ id: m.id, key: anchor, label: { kind: "member" as const, member: m }, items: items.filter((it) => it.who.some((w) => w.id === m.id)) })),
                  ]
                : [{ id: anchor, key: anchor, label: null, items }]
            }
            barDays={[anchor]}
            barItems={items.filter((it) => isBar(it.o))}
            todayKey={todayKey}
            now={now}
            tz={tz}
            onOpen={setSelected}
          />
        )}
        {view === "month" && (
          <MonthGrid
            gridStart={range[0]}
            weeks={Math.round((dayNumOfKey(range[1]) - dayNumOfKey(range[0]) + 1) / 7)}
            month={civil(dayNumOfKey(anchor)).m}
            items={items}
            todayKey={todayKey}
            tz={tz}
            onOpen={setSelected}
            onPickDay={(k) => {
              setAnchor(k);
              setView("day");
            }}
          />
        )}
      </main>

      {selected && (
        <EventDetail
          item={selected}
          tz={tz}
          sourceName={selected.o.event.source_id ? (snap?.calendar_sources ?? []).find((s) => s.id === selected.o.event.source_id)?.name ?? null : null}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

/* ── Day / Week: a time grid ─────────────────────────────────────────────────── */

type Column = {
  id: string;
  key: string;
  label: null | { kind: "everyone" } | { kind: "member"; member: Member };
  items: Item[];
};
type Laid = { it: Item; start: number; end: number; col: number; cols: number };

/** Side-by-side placement for overlapping blocks in one column. */
function layout(items: Item[], dayKey: string, tz: string): Laid[] {
  const blocks = items
    .filter((it) => !isBar(it.o))
    .map((it) => {
      const span = spanOnDay(it.o, dayKey, tz);
      if (!span) return null;
      const end = it.o.endMs > it.o.startMs ? Math.max(span.end, span.start + 30) : span.start + 60;
      return { it, start: span.start, end: Math.min(24 * 60, end), col: 0, cols: 1 };
    })
    .filter((x): x is Laid => !!x)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Laid[] = [];
  let cluster: Laid[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const colEnds: number[] = [];
    for (const b of cluster) {
      let c = colEnds.findIndex((e) => b.start >= e);
      if (c < 0) {
        c = colEnds.length;
        colEnds.push(b.end);
      } else colEnds[c] = b.end;
      b.col = c;
    }
    for (const b of cluster) {
      b.cols = colEnds.length;
      out.push(b);
    }
    cluster = [];
    clusterEnd = -1;
  };
  for (const b of blocks) {
    if (cluster.length && b.start >= clusterEnd) flush();
    cluster.push(b);
    clusterEnd = Math.max(clusterEnd, b.end);
  }
  if (cluster.length) flush();
  return out;
}

/** Pack spanning bars into lanes across `days` (each bar on the first free lane). */
function lanes(items: Item[], days: string[]): { it: Item; from: number; to: number; lane: number }[] {
  const first = days[0];
  const last = days[days.length - 1];
  const bars = items
    .filter((it) => it.o.endKey >= first && it.o.startKey <= last)
    .map((it) => ({
      it,
      from: Math.max(0, dayNumOfKey(it.o.startKey) - dayNumOfKey(first)),
      to: Math.min(days.length - 1, dayNumOfKey(it.o.endKey) - dayNumOfKey(first)),
      lane: 0,
    }))
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from));
  const laneEnds: number[] = [];
  for (const b of bars) {
    let l = laneEnds.findIndex((e) => e < b.from);
    if (l < 0) {
      l = laneEnds.length;
      laneEnds.push(b.to);
    } else laneEnds[l] = b.to;
    b.lane = l;
  }
  return bars;
}

function TimeGrid({
  columns,
  barDays,
  barItems,
  todayKey,
  now,
  tz,
  onOpen,
  onPickDay,
}: {
  columns: Column[];
  barDays: string[];
  barItems: Item[];
  todayKey: string;
  now: number;
  tz: string;
  onOpen: (it: Item) => void;
  onPickDay?: (key: string) => void;
}) {
  const laid = useMemo(() => columns.map((c) => layout(c.items, c.key, tz)), [columns, tz]);
  const { from, to } = useMemo(() => {
    let lo = 7;
    let hi = 20;
    for (const col of laid)
      for (const b of col) {
        lo = Math.min(lo, Math.floor(b.start / 60));
        hi = Math.max(hi, Math.ceil(b.end / 60));
      }
    return { from: Math.max(0, lo), to: Math.min(24, hi) };
  }, [laid]);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const nowMin = minutesIntoDayInTz(now, tz);

  // Open scrolled to the first thing (or now, whichever is earlier).
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstMin = laid.flat().reduce((m, b) => Math.min(m, b.start), Number.POSITIVE_INFINITY);
  const scrollTarget = Math.min(columns.some((c) => c.key === todayKey) ? nowMin : 24 * 60, Number.isFinite(firstMin) ? firstMin : 9 * 60);
  const scrollKey = columns.map((c) => `${c.id}@${c.key}`).join("|");
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = Math.max(0, ((scrollTarget - from * 60) / 60) * HOUR_H - 40);
    // Only when the shown days/people change — not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey, from]);

  const bars = lanes(barItems, barDays);
  const laneCount = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
  const shownLanes = Math.min(laneCount, 3);
  const isWeek = barDays.length > 1;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60">
      {/* Column heads: days (week) or people (day) */}
      <div className="flex border-b border-kline/60" style={{ paddingRight: 6 }}>
        <div className="w-14 shrink-0" />
        {columns.map((c) => {
          const isToday = c.key === todayKey;
          if (c.label?.kind === "member") {
            return (
              <div key={c.id} className="flex min-w-0 flex-1 items-center justify-center gap-2 py-2.5">
                <MemberAvatar member={c.label.member} size={30} />
                <span className="truncate text-[15px] font-bold text-ktext">{c.label.member.name}</span>
              </div>
            );
          }
          if (c.label?.kind === "everyone") {
            return (
              <div key={c.id} className="flex min-w-0 flex-1 items-center justify-center gap-2 py-2.5">
                <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-kraise text-kwater">
                  <Users className="h-4 w-4" />
                </span>
                <span className="truncate text-[15px] font-bold text-ktext">Everyone</span>
              </div>
            );
          }
          return (
            <button
              key={c.id}
              onClick={() => onPickDay?.(c.key)}
              disabled={!onPickDay}
              className={cn("flex min-w-0 flex-1 items-center justify-center gap-2 py-2.5 transition", onPickDay && "hover:bg-kraise/60")}
            >
              <span className={cn("text-[13px] font-bold uppercase tracking-wide", isToday ? "text-kwater" : "text-kmute")}>
                {DOW[weekdayOf(dayNumOfKey(c.key))]}
              </span>
              <span
                className={cn(
                  "flex h-9 min-w-9 items-center justify-center rounded-full px-2 font-display text-xl font-bold tabular-nums",
                  isToday ? "bg-kwater text-konwater" : "text-ktext",
                )}
              >
                {civil(dayNumOfKey(c.key)).d}
              </span>
            </button>
          );
        })}
      </div>

      {/* All-day in person columns: each person's own all-day things under their name */}
      {laneCount > 0 && columns.some((c) => c.label) && (
        <div className="flex border-b border-kline/60 bg-kraise/40" style={{ paddingRight: 6 }}>
          <div className="flex w-14 shrink-0 items-start justify-end pr-2 pt-2 text-[11px] font-bold uppercase leading-tight text-kmute">All day</div>
          {columns.map((c) => {
            const mine = c.items.filter((it) => isBar(it.o));
            return (
              <div key={c.id} className="min-w-0 flex-1 space-y-1 border-l border-kline-soft px-1 py-1.5">
                {mine.slice(0, 3).map((it) => (
                  <button
                    key={it.o.key}
                    onClick={() => onOpen(it)}
                    className="block w-full truncate rounded-md px-2 text-left text-[13px] font-semibold leading-[26px] text-ktext"
                    style={{ background: memberTint(it.color, 22), borderLeft: `3px solid ${it.color}` }}
                  >
                    {wallTitle(it.o.event)}
                  </button>
                ))}
                {mine.length > 3 && <p className="px-1 text-[11px] font-bold text-kmute">+{mine.length - 3} more</p>}
              </div>
            );
          })}
        </div>
      )}

      {/* Spanning bars: all-day and multi-day */}
      {laneCount > 0 && !columns.some((c) => c.label) && (
        <div className="flex border-b border-kline/60 bg-kraise/40" style={{ paddingRight: 6 }}>
          <div className="flex w-14 shrink-0 items-start justify-end pr-2 pt-2 text-[11px] font-bold uppercase leading-tight text-kmute">All day</div>
          <div className="relative min-w-0 flex-1 py-1.5" style={{ height: shownLanes * 30 + 12 + (laneCount > shownLanes ? 18 : 0) }}>
            {bars
              .filter((b) => b.lane < shownLanes)
              .map((b) => {
                const n = isWeek ? barDays.length : 1;
                const left = isWeek ? (b.from / n) * 100 : 0;
                const width = isWeek ? ((b.to - b.from + 1) / n) * 100 : 100;
                const startsBefore = b.it.o.startKey < barDays[0];
                const endsAfter = b.it.o.endKey > barDays[barDays.length - 1];
                return (
                  <button
                    key={b.it.o.key}
                    onClick={() => onOpen(b.it)}
                    className="absolute truncate px-2 text-left text-[13px] font-semibold leading-[26px] text-ktext"
                    style={{
                      top: 6 + b.lane * 30,
                      height: 26,
                      left: `calc(${left}% + 3px)`,
                      width: `calc(${width}% - 6px)`,
                      background: memberTint(b.it.color, 22),
                      borderLeft: startsBefore ? undefined : `3px solid ${b.it.color}`,
                      borderRadius: `${startsBefore ? 0 : 6}px ${endsAfter ? 0 : 6}px ${endsAfter ? 0 : 6}px ${startsBefore ? 0 : 6}px`,
                    }}
                  >
                    {startsBefore && "‹ "}
                    {wallTitle(b.it.o.event)}
                  </button>
                );
              })}
            {laneCount > shownLanes && (
              <p className="absolute bottom-0.5 left-2 text-[11px] font-bold text-kmute">
                +{bars.filter((b) => b.lane >= shownLanes).length} more
              </p>
            )}
          </div>
        </div>
      )}

      {/* The hours */}
      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="flex" style={{ height: (to - from) * HOUR_H, paddingRight: 6 }}>
          <div className="relative w-14 shrink-0">
            {hours.map((h, i) => (
              <div key={h} className="absolute right-2 -translate-y-1/2 text-[12px] font-semibold text-kmute" style={{ top: i * HOUR_H }}>
                {i === 0 ? "" : fmtHour(h)}
              </div>
            ))}
          </div>
          {columns.map((c, ci) => {
            const isToday = c.key === todayKey;
            const showNow = isToday && nowMin >= from * 60 && nowMin <= to * 60;
            return (
              <div key={c.id} className={cn("relative min-w-0 flex-1 border-l border-kline-soft", isToday && isWeek && "bg-kwater/[0.04]")}>
                {hours.map((h, i) => (
                  <div key={h} className="absolute inset-x-0 border-t border-kline-soft" style={{ top: i * HOUR_H }} />
                ))}
                {laid[ci].map(({ it, start, end, col, cols }) => {
                  const top = ((start - from * 60) / 60) * HOUR_H;
                  const height = Math.max(28, ((end - start) / 60) * HOUR_H - 2);
                  const w = 100 / cols;
                  const tall = height >= 50;
                  return (
                    <button
                      key={it.o.key + c.id}
                      onClick={() => onOpen(it)}
                      className="absolute overflow-hidden rounded-lg px-2 py-1 text-left transition active:scale-[0.98]"
                      style={{
                        top,
                        height,
                        left: `calc(${col * w}% + 2px)`,
                        width: `calc(${w}% - 4px)`,
                        background: memberTint(it.color, 20),
                        borderLeft: `4px solid ${it.color}`,
                      }}
                    >
                      <span className="block truncate text-[14px] font-bold leading-tight text-ktext">{wallTitle(it.o.event)}</span>
                      {tall && (
                        <span className="mt-0.5 block truncate text-[12px] leading-tight text-kmute">
                          {formatTimeInTz(it.o.startMs, tz)}
                          {!isWeek && !c.label && it.who.length > 0 && ` · ${it.who.map((m) => m.name).join(", ")}`}
                        </span>
                      )}
                    </button>
                  );
                })}
                {showNow && (
                  <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: ((nowMin - from * 60) / 60) * HOUR_H }}>
                    <div className="relative h-0 border-t-2 border-red-500">
                      {ci === 0 && <span className="absolute -left-1 -top-[5px] h-2.5 w-2.5 rounded-full bg-red-500" />}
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

/* ── Month ──────────────────────────────────────────────────────────────────── */

function MonthGrid({
  gridStart,
  weeks,
  month,
  items,
  todayKey,
  tz,
  onOpen,
  onPickDay,
}: {
  gridStart: string;
  weeks: number;
  month: number;
  items: Item[];
  todayKey: string;
  tz: string;
  onOpen: (it: Item) => void;
  onPickDay: (key: string) => void;
}) {
  const MAX_ROWS = 3; // bar lanes + single-day lines per cell
  const spans = (it: Item) => isBar(it.o) || it.o.startKey !== it.o.endKey;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60">
      <div className="grid grid-cols-7 border-b border-kline/60 text-center text-[13px] font-bold uppercase tracking-wide text-kmute">
        {DOW.map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1" style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {Array.from({ length: weeks }, (_, w) => {
          const days = Array.from({ length: 7 }, (_, i) => addDays(gridStart, w * 7 + i));
          const bars = lanes(items.filter(spans), days);
          const barLanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
          const shownBarLanes = Math.min(barLanes, MAX_ROWS);
          return (
            <div key={w} className="relative grid min-h-0 grid-cols-7 border-b border-kline-soft last:border-b-0">
              {days.map((key, i) => {
                const c = civil(dayNumOfKey(key));
                const inMonth = c.m === month;
                const singles = items.filter((it) => !spans(it) && it.o.startKey === key);
                const barsHere = bars.filter((b) => b.from <= i && b.to >= i);
                const room = Math.max(0, MAX_ROWS - shownBarLanes);
                const hidden = Math.max(0, singles.length - room) + barsHere.filter((b) => b.lane >= shownBarLanes).length;
                return (
                  <button
                    key={key}
                    onClick={() => onPickDay(key)}
                    className={cn(
                      "flex min-h-0 flex-col overflow-hidden border-r border-kline-soft p-1.5 text-left transition last:border-r-0 hover:bg-kraise/50",
                      !inMonth && "bg-kraise/25",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 min-w-7 shrink-0 items-center justify-center self-start rounded-full px-1.5 text-[14px] font-bold tabular-nums",
                        key === todayKey ? "bg-kwater text-konwater" : inMonth ? "text-ktext" : "text-ksubtle",
                      )}
                    >
                      {c.d}
                    </span>
                    {/* room for the bar lanes drawn over the row */}
                    <span className="shrink-0" style={{ height: shownBarLanes * 22 }} />
                    <span className="min-h-0 space-y-0.5 overflow-hidden">
                      {singles.slice(0, room).map((it) => (
                        <span key={it.o.key} className="flex items-center gap-1 truncate rounded px-1 text-[12px] font-semibold leading-[20px] text-ktext">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.color }} />
                          {!it.o.allDay && (
                            <span className="shrink-0 tabular-nums text-kmute">
                              {formatTimeInTz(it.o.startMs, tz).replace(/:00|\s/g, "").toLowerCase()}
                            </span>
                          )}
                          <span className="truncate">{wallTitle(it.o.event)}</span>
                        </span>
                      ))}
                      {hidden > 0 && <span className="block px-1 text-[11px] font-bold text-kmute">+{hidden} more</span>}
                    </span>
                  </button>
                );
              })}
              {/* Spanning bars on top of the row */}
              {bars
                .filter((b) => b.lane < shownBarLanes)
                .map((b) => (
                  <button
                    key={b.it.o.key}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(b.it);
                    }}
                    className="absolute truncate rounded-md px-1.5 text-left text-[12px] font-semibold leading-[20px] text-ktext"
                    style={{
                      top: 36 + b.lane * 22,
                      height: 20,
                      left: `calc(${(b.from / 7) * 100}% + 3px)`,
                      width: `calc(${((b.to - b.from + 1) / 7) * 100}% - 6px)`,
                      background: memberTint(b.it.color, 24),
                      borderLeft: `3px solid ${b.it.color}`,
                    }}
                  >
                    {wallTitle(b.it.o.event)}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Schedule ───────────────────────────────────────────────────────────────── */

function ScheduleList({ items, todayKey, tz, onOpen }: { items: Item[]; todayKey: string; tz: string; onOpen: (it: Item) => void }) {
  const days = new Map<string, Item[]>();
  for (const it of items) {
    const k = it.o.startKey < todayKey ? todayKey : it.o.startKey; // still-going multi-day things sit on today
    if (!days.has(k)) days.set(k, []);
    days.get(k)!.push(it);
  }
  if (days.size === 0) return <KEmpty icon={CalendarDays} title="Nothing scheduled" hint="The next month is clear." />;
  return (
    <div className="space-y-5 pb-4">
      {[...days.entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, list]) => (
          <div key={key}>
            <p className="mb-2 px-1 text-[13px] font-bold uppercase tracking-[0.12em] text-kmute">
              {key === todayKey ? "Today · " : key === addDays(todayKey, 1) ? "Tomorrow · " : ""}
              {fmtKey(key, { weekday: "long", month: "short", day: "numeric" })}
            </p>
            <div className="space-y-2">
              {list.map((it) => (
                <button
                  key={it.o.key}
                  onClick={() => onOpen(it)}
                  className="flex w-full items-center gap-4 rounded-2xl bg-kpanel p-4 text-left shadow-k ring-1 ring-kline/60 transition active:scale-[0.99]"
                >
                  <span className="w-1.5 self-stretch rounded-full" style={{ background: it.color }} />
                  <div className="w-[84px] shrink-0">
                    <p className="text-[16px] font-bold tabular-nums text-ktext">{it.o.allDay ? "All day" : formatTimeInTz(it.o.startMs, tz)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[19px] font-bold text-ktext">{wallTitle(it.o.event)}</p>
                    <p className="flex flex-wrap items-center gap-x-2 text-[14px] text-kmute">
                      <span>{it.who.length ? it.who.map((m) => m.name).join(", ") : "Everyone"}</span>
                      {it.o.event.location && !it.o.event.is_private && (
                        <span className="inline-flex items-center gap-1">
                          · <MapPin className="h-3.5 w-3.5" /> {it.o.event.location}
                        </span>
                      )}
                    </p>
                  </div>
                  <MemberStack members={it.who} size={32} />
                </button>
              ))}
            </div>
          </div>
        ))}
    </div>
  );
}

/* ── Event sheet ────────────────────────────────────────────────────────────── */

/** Tap any event for the whole picture. Read aloud only on request (the speaker). */
function EventDetail({ item, tz, sourceName, onClose }: { item: Item; tz: string; sourceName: string | null; onClose: () => void }) {
  const { o, who, color } = item;
  const e = o.event;
  const priv = !!e.is_private;
  const multiDay = o.startKey !== o.endKey;
  const dateStr = multiDay
    ? `${fmtKey(o.startKey, { weekday: "short", month: "short", day: "numeric" })} – ${fmtKey(o.endKey, { weekday: "short", month: "short", day: "numeric" })}`
    : fmtKey(o.startKey, { weekday: "long", month: "long", day: "numeric" });
  const timeStr = o.allDay
    ? "All day"
    : o.endMs > o.startMs
      ? `${formatTimeInTz(o.startMs, tz)} – ${formatTimeInTz(o.endMs, tz)}`
      : formatTimeInTz(o.startMs, tz);
  const rule = ruleOf(e);
  const repeat = rule ? describeRRule(rule, dayKeyInTz(Date.parse(e.starts_at), e.tzid || tz)) : o.seriesId ? "Part of a repeating event" : null;
  const spoken =
    `${wallTitle(e)}. ${dateStr}. ${timeStr}.` +
    (who.length ? ` ${who.map((m) => m.name).join(" and ")}.` : "") +
    (!priv && e.location ? ` At ${e.location}.` : "");

  const rows: { key: string; node: ReactNode }[] = [];
  rows.push({
    key: "who",
    node: who.length ? (
      <span className="flex flex-wrap items-center gap-3">
        {who.map((m) => (
          <span key={m.id} className="inline-flex items-center gap-1.5">
            <MemberAvatar member={m} size={26} /> {m.name}
          </span>
        ))}
      </span>
    ) : (
      <>
        <Users className="h-4 w-4 text-kmute" />
        <span>Everyone</span>
      </>
    ),
  });
  if (!priv && e.location)
    rows.push({
      key: "loc",
      node: (
        <>
          <MapPin className="h-4 w-4 text-kmute" />
          <span>{e.location}</span>
        </>
      ),
    });
  if (repeat)
    rows.push({
      key: "rep",
      node: (
        <>
          <Repeat className="h-4 w-4 text-kmute" />
          <span>{repeat}</span>
        </>
      ),
    });
  if (!priv && e.notes)
    rows.push({
      key: "notes",
      node: (
        <>
          <StickyNote className="mt-0.5 h-4 w-4 shrink-0 self-start text-kmute" />
          <span className="whitespace-pre-line">{e.notes}</span>
        </>
      ),
    });
  if (!priv && e.responsible_label) rows.push({ key: "resp", node: <span className="pl-6 text-kmute">{e.responsible_label}</span> });

  return (
    <KSheet
      onClose={onClose}
      accent={color}
      labelledBy="event-title"
      title={
        <div className="flex items-start gap-3">
          <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
          <div className="min-w-0">
            <h2 id="event-title" className="flex items-center gap-2 break-words font-display text-2xl font-bold leading-tight text-ktext">
              {priv && <Lock className="h-5 w-5 shrink-0 text-kmute" />}
              {!priv && e.emoji ? `${e.emoji} ` : ""}
              {wallTitle(e)}
            </h2>
            <p className="mt-1 text-[15px] font-semibold text-kwater">
              {dateStr} · {timeStr}
            </p>
            {(sourceName || e.google_event_id) && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-kmute">
                <Cloud className="h-3.5 w-3.5" /> From {sourceName ?? "Google Calendar"}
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
      <div className="space-y-3 px-5 pb-5 pt-2">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-2.5 text-[15px] text-ktext">
            {r.node}
          </div>
        ))}
      </div>
    </KSheet>
  );
}
