"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Cloud, Lock, MapPin, Repeat, StickyNote, Users, Volume2 } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskEvent } from "@/lib/kiosk/types";
import { eventInvolves, eventMembers, firstName, type Member } from "@/lib/members";
import { eventsInRange, ruleOf, spanOnDay, type Occurrence } from "@/lib/calendar/expand";
import { civil, dayNumOfKey, describeRRule, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz, tzFromSettings } from "@/lib/tz";
import { speak } from "@/lib/kiosk/feedback";
import { MemberAvatar, MemberStack } from "./Member";
import { StepPic } from "./StepPic";
import { useBox } from "./fx/useBox";
import { useSwipe } from "./fx/useSwipe";
import { NowBoat } from "./wall/DayBar";
import { untilLabel, wallTitle } from "./wall/TodayView";
import { useNow } from "./wall/useNow";
import { KButton, KEmpty, KIconButton, KSegmented, KSheet } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;
type View = "day" | "week" | "month" | "agenda";
type Occ = Occurrence<KioskEvent>;
/** An occurrence as the wall draws it: its people and its color. */
type Item = { o: Occ; who: Member[]; color: string };

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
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
  // Which way the next page comes in from: 1 = later (the right), -1 = earlier, 0 = in place.
  const [dir, setDir] = useState(0);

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
    if (view === "agenda") return;
    setDir(dir);
    if (view === "month") {
      const c = civil(dayNumOfKey(anchor));
      const m = c.m - 1 + dir;
      const y = c.y + Math.floor(m / 12);
      const mm = ((m % 12) + 12) % 12;
      setAnchor(`${y}-${String(mm + 1).padStart(2, "0")}-01`);
    } else setAnchor(addDays(anchor, view === "week" ? dir * 7 : dir));
  }

  const swipe = useSwipe(shift);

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
  // Day, with everyone shown: a column for each person who has something on (and "Everyone").
  const busy = view === "day" && !filter ? members.filter((m) => items.some((it) => it.who.some((w) => w.id === m.id))) : [];
  const together = items.some((it) => it.who.length === 0);
  const personColumns = busy.length > 0 && busy.length + (together ? 1 : 0) >= 2;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="tide-fade flex min-h-[64px] shrink-0 items-center justify-between gap-4 px-5 pt-1">
        <div className="flex min-w-0 items-center gap-2">
          {view !== "agenda" && (
            <>
              <KIconButton variant="panel" onClick={() => shift(-1)} aria-label="Earlier">
                <ChevronLeft className="h-5 w-5" />
              </KIconButton>
              <KIconButton variant="panel" onClick={() => shift(1)} aria-label="Later">
                <ChevronRight className="h-5 w-5" />
              </KIconButton>
            </>
          )}
          <h1 key={title} className={cn("tide-fade truncate font-display text-[28px] font-extrabold tracking-tight text-ktext", view !== "agenda" ? "ml-2" : "ml-1")}>
            {title}
          </h1>
          {!showingToday && (
            <KButton
              size="sm"
              variant="panel"
              className="tide-fade ml-2 !h-11 shrink-0 rounded-full"
              onClick={() => {
                setDir(anchor > todayKey ? -1 : 1);
                setAnchor(todayKey);
              }}
            >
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
            setDir(0);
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

      <main
        key={`${view}:${range[0]}`}
        className={cn("min-h-0 flex-1 px-5 pb-5 pt-3", dir ? "tide-side" : "tab-in")}
        style={{ "--from": `${dir * 36}px`, touchAction: "pan-y" } as CSSProperties}
        {...swipe}
      >
        {view === "agenda" && (
          <div className="soft-scroll -mx-2 h-full overflow-y-auto px-2 pt-1">
            <ScheduleList items={items} todayKey={todayKey} now={now} tz={tz} onOpen={setSelected} />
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
              setDir(0);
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
                    ...(together
                      ? [{ id: "everyone", key: anchor, label: { kind: "everyone" as const }, items: items.filter((it) => it.who.length === 0) }]
                      : []),
                    ...busy.map((m) => ({ id: m.id, key: anchor, label: { kind: "member" as const, member: m }, items: items.filter((it) => it.who.some((w) => w.id === m.id)) })),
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
            onOpen={setSelected}
            onPickDay={(k) => {
              setDir(0);
              setAnchor(k);
              setView("day");
            }}
          />
        )}
      </main>

      {selected && (
        <EventDetail
          item={selected}
          now={now}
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
/** The shortest a block on the grid is drawn, in pixels. */
const MIN_BLOCK = 30;

/** The minutes of the day a block covers (something with no end gets an hour). */
function blockOn(it: Item, dayKey: string, tz: string): { start: number; end: number } | null {
  if (isBar(it.o)) return null;
  const span = spanOnDay(it.o, dayKey, tz);
  return span && { start: span.start, end: it.o.endMs > it.o.startMs ? span.end : span.start + 60 };
}

/** Side-by-side placement for overlapping blocks in one column. `least` = the fewest minutes a
 *  block can be drawn as (it has to be tall enough to read). */
function layout(items: Item[], dayKey: string, tz: string, least: number): Laid[] {
  const blocks = items
    .map((it) => {
      const b = blockOn(it, dayKey, tz);
      return b && { it, start: b.start, end: Math.min(24 * 60, Math.max(b.end, b.start + least)), col: 0, cols: 1 };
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
  let from = 7;
  let to = 20;
  let latest = 0;
  for (const c of columns)
    for (const it of c.items) {
      const b = blockOn(it, c.key, tz);
      if (!b) continue;
      from = Math.min(from, Math.floor(b.start / 60));
      to = Math.max(to, Math.min(24, Math.ceil(b.end / 60)));
      latest = Math.max(latest, b.end);
    }
  const nowMin = minutesIntoDayInTz(now, tz);
  const todayIndex = columns.findIndex((c) => c.key === todayKey);
  // Room under the last thing (and under "now" on today), so nothing sits on the bottom edge.
  if (todayIndex >= 0 && nowMin >= from * 60) latest = Math.max(latest, nowMin);
  if (latest > to * 60 - 45) to = Math.min(24, to + 1);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);

  // The whole day on one screen when there's room for it (nobody should have to scroll to find
  // out about tonight); otherwise hours you can still read.
  const [host, box] = useBox();
  const hourH = box ? Math.max(36, Math.min(84, box.h / hours.length)) : 48;
  // Where "now" is down the grid (today only, while it's inside the hours shown).
  const nowY = todayIndex >= 0 && nowMin >= from * 60 && nowMin <= to * 60 ? ((nowMin - from * 60) / 60) * hourH : null;
  const laid = columns.map((c) => layout(c.items, c.key, tz, Math.ceil((MIN_BLOCK / hourH) * 60)));

  // Open scrolled to the first thing (or now, whichever is earlier). When the hours don't all fit
  // and it's already afternoon today, open on "now" instead: tonight matters more than this morning.
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstMin = laid.flat().reduce((m, b) => Math.min(m, b.start), Number.POSITIVE_INFINITY);
  const scrollTarget = Math.min(todayIndex >= 0 ? nowMin : 24 * 60, Number.isFinite(firstMin) ? firstMin : 9 * 60);
  const scrollKey = columns.map((c) => `${c.id}@${c.key}`).join("|");
  const fits = !box || (to - from) * hourH <= box.h + 1;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (nowY != null && nowMin >= 12 * 60 && box) el.scrollTop = Math.max(0, nowY - box.h * 0.55);
    else el.scrollTop = Math.max(0, ((scrollTarget - from * 60) / 60) * hourH - 40);
    // Only when the shown days/people change — not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey, from, hourH]);

  const bars = lanes(barItems, barDays);
  const laneCount = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
  const shownLanes = Math.min(laneCount, 3);
  const isWeek = barDays.length > 1;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[24px] bg-kpanel shadow-k ring-1 ring-kline/50">
      {/* Column heads: days (week) or people (day). One day for one person says it in the title. */}
      <div className={cn("flex shrink-0 border-b border-kline/50", columns.length === 1 && "hidden")} style={{ paddingRight: 6 }}>
        <div className="w-16 shrink-0" />
        {columns.map((c) => {
          const isToday = c.key === todayKey;
          if (c.label?.kind === "member") {
            return (
              <div key={c.id} className={cn("flex min-w-0 flex-1 items-center justify-center gap-x-2.5 gap-y-1 px-1 py-2.5", columns.length > 5 && "flex-col")}>
                <MemberAvatar member={c.label.member} size={36} />
                <span className="max-w-full truncate text-[16px] font-bold leading-tight text-ktext">{firstName(c.label.member.name)}</span>
              </div>
            );
          }
          if (c.label?.kind === "everyone") {
            return (
              <div key={c.id} className={cn("flex min-w-0 flex-1 items-center justify-center gap-x-2.5 gap-y-1 px-1 py-2.5", columns.length > 5 && "flex-col")}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-kwater/14 text-kwater">
                  <Users className="h-[18px] w-[18px]" />
                </span>
                <span className="max-w-full truncate text-[16px] font-bold leading-tight text-ktext">Everyone</span>
              </div>
            );
          }
          return (
            <button
              key={c.id}
              onClick={() => onPickDay?.(c.key)}
              disabled={!onPickDay}
              className={cn("flex min-w-0 flex-1 items-center justify-center gap-1.5 py-2.5", c.key < todayKey && "opacity-55")}
            >
              <span className={cn("text-[16px] font-semibold", isToday ? "text-kwater" : "text-kmute")}>{DOW[weekdayOf(dayNumOfKey(c.key))]}</span>
              <span
                className={cn(
                  "flex h-10 min-w-10 items-center justify-center rounded-full px-2 font-display text-[22px] font-bold tabular-nums",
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
        <div className="flex shrink-0 border-b border-kline/50" style={{ paddingRight: 6 }}>
          <div className="flex w-16 shrink-0 items-start justify-end pr-2.5 pt-3 text-[14px] font-semibold leading-tight text-kmute">All day</div>
          {columns.map((c) => {
            const mine = c.items.filter((it) => isBar(it.o));
            return (
              <div key={c.id} className="min-w-0 flex-1 space-y-1 border-l border-kline-soft px-1 py-1.5">
                {mine.slice(0, 3).map((it) => (
                  <button
                    key={it.o.key}
                    onClick={() => onOpen(it)}
                    className="cal-bar relative block h-9 w-full rounded-[11px] text-[15px] leading-[36px]"
                    style={{ "--tone": it.color } as CSSProperties}
                  >
                    {wallTitle(it.o.event)}
                  </button>
                ))}
                {mine.length > 3 && <p className="px-1.5 text-[14px] font-semibold text-kmute">{mine.length - 3} more</p>}
              </div>
            );
          })}
        </div>
      )}

      {/* Spanning bars: all-day and multi-day */}
      {laneCount > 0 && !columns.some((c) => c.label) && (
        <div className="flex shrink-0 border-b border-kline/50" style={{ paddingRight: 6 }}>
          <div className="flex w-16 shrink-0 items-start justify-end pr-2.5 pt-3 text-[14px] font-semibold leading-tight text-kmute">All day</div>
          <div className="relative min-w-0 flex-1 py-1.5" style={{ height: shownLanes * 40 + 8 + (laneCount > shownLanes ? 22 : 0) }}>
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
                    className={cn("cal-bar absolute h-9 text-[15px] leading-[36px]", startsBefore && "cal-bar--on")}
                    style={
                      {
                        top: 6 + b.lane * 40,
                        left: `calc(${left}% + 3px)`,
                        width: `calc(${width}% - 6px)`,
                        "--tone": b.it.color,
                        borderRadius: `${startsBefore ? 0 : 11}px ${endsAfter ? 0 : 11}px ${endsAfter ? 0 : 11}px ${startsBefore ? 0 : 11}px`,
                      } as CSSProperties
                    }
                  >
                    {startsBefore && "‹ "}
                    {wallTitle(b.it.o.event)}
                  </button>
                );
              })}
            {laneCount > shownLanes && (
              <p className="absolute bottom-0.5 left-2 text-[14px] font-semibold text-kmute">{bars.filter((b) => b.lane >= shownLanes).length} more</p>
            )}
          </div>
        </div>
      )}

      {/* The hours */}
      <div ref={host} className="min-h-0 flex-1">
      <div ref={scrollRef} className={cn("relative h-full overflow-y-auto", fits ? "no-scrollbar" : "soft-scroll")} style={{ touchAction: "pan-y" }}>
        <div className="flex" style={{ height: (to - from) * hourH, paddingRight: 6 }}>
          {/* The hours, and the boat that marks "now" beside them: out here it never sits on an event's words. */}
          <div className="relative w-16 shrink-0">
            {hours.map((h, i) => (
              <div
                key={h}
                className={cn("absolute right-2.5 -translate-y-1/2 text-[14px] font-semibold tabular-nums text-kmute transition-opacity duration-700", (i === 0 || (nowY != null && i * hourH > nowY - 40 && i * hourH < nowY + 13)) && "opacity-0")}
                style={{ top: i * hourH }}
              >
                {fmtHour(h)}
              </div>
            ))}
            {nowY != null && (
              <div className="cal-now pointer-events-none absolute inset-x-0 z-10" style={{ top: nowY }}>
                <NowBoat size={30} className="boat-bob absolute -top-[27px] right-1.5" />
                <span className="absolute left-[calc(100%-14px)] right-0 top-0 border-t-2 border-kwater" />
              </div>
            )}
          </div>
          {columns.map((c, ci) => {
            const isToday = c.key === todayKey;
            const showNow = isToday && nowY != null;
            return (
              <div key={c.id} className="relative min-w-0 flex-1 border-l border-kline-soft">
                {/* The part of today that's gone: the tide has come up to now. */}
                {isToday && <div className="cal-tide" style={{ height: Math.max(0, Math.min((to - from) * hourH, ((nowMin - from * 60) / 60) * hourH)) }} aria-hidden />}
                {hours.map((h, i) => (
                  <div key={h} className="absolute inset-x-0 border-t border-kline-soft" style={{ top: i * hourH }} />
                ))}
                {laid[ci].map(({ it, start, end, col, cols }) => {
                  const top = ((start - from * 60) / 60) * hourH + 1;
                  const height = Math.max(MIN_BLOCK - 2, ((end - start) / 60) * hourH - 2);
                  const w = 100 / cols;
                  const roomy = height >= 50;
                  const tall = height >= 37;
                  const faces = isWeek && height >= 84 && it.who.length > 0;
                  return (
                    <button
                      key={it.o.key + c.id}
                      onClick={() => onOpen(it)}
                      className={cn("cal-event", !roomy && "cal-event--low", Math.max(it.o.endMs, it.o.startMs + 1_800_000) < now && "cal-event--past")}
                      style={{ top, height, left: `calc(${col * w}% + 3px)`, width: `calc(${w}% - 6px)`, "--tone": it.color } as CSSProperties}
                    >
                      <span className={cn("block font-semibold text-ktext", cols > 2 ? "text-[14px]" : cols > 1 || !roomy ? "text-[15px]" : "text-[16px]", "leading-[1.2]", height >= 66 ? "line-clamp-2" : "truncate")}>
                        {wallTitle(it.o.event)}
                      </span>
                      {tall && (
                        <span className={cn("block truncate font-medium text-ktext/75", roomy ? "mt-0.5" : "", "text-[14px] leading-[1.2]")}>
                          {formatTimeInTz(it.o.startMs, tz)}
                          {!isWeek && !c.label && it.who.length > 0 && ` · ${it.who.map((m) => firstName(m.name)).join(", ")}`}
                        </span>
                      )}
                      {faces && (
                        <span className="absolute bottom-1.5 left-3.5">
                          <MemberStack members={it.who} size={24} max={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
                {/* The tide line: solid across today, a faint wake over the days already behind it. */}
                {showNow && <div className="cal-now pointer-events-none absolute inset-x-0 z-10 border-t-2 border-kwater" style={{ top: nowY ?? 0 }} />}
                {!showNow && nowY != null && ci < todayIndex && <div className="cal-now pointer-events-none absolute inset-x-0 z-[5] border-t-2 border-dotted border-kwater/40" style={{ top: nowY }} />}
              </div>
            );
          })}
        </div>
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
  onOpen,
  onPickDay,
}: {
  gridStart: string;
  weeks: number;
  month: number;
  items: Item[];
  todayKey: string;
  onOpen: (it: Item) => void;
  onPickDay: (key: string) => void;
}) {
  // As many lines in a day as really fit under its number (never half of one).
  const [host, box] = useBox();
  const rowH = box ? box.h / weeks : 110;
  const snug = rowH < 104;
  const head = snug ? 33 : 39; // the day's number
  const line = snug ? 21 : 25;
  const slots = Math.max(1, Math.floor((rowH - head - 3) / line));
  const spans = (it: Item) => isBar(it.o) || it.o.startKey !== it.o.endKey;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[24px] bg-kpanel shadow-k ring-1 ring-kline/50">
      <div className="grid shrink-0 grid-cols-7 border-b border-kline/50 text-center text-[15px] font-semibold text-kmute">
        {DOW.map((d) => (
          <div key={d} className="py-2.5">
            {d}
          </div>
        ))}
      </div>
      <div ref={host} className="grid min-h-0 flex-1" style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {Array.from({ length: weeks }, (_, w) => {
          const days = Array.from({ length: 7 }, (_, i) => addDays(gridStart, w * 7 + i));
          const bars = lanes(items.filter(spans), days);
          const barLanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
          const shownBarLanes = Math.min(barLanes, slots);
          return (
            <div key={w} className="relative grid min-h-0 grid-cols-7 border-b border-kline-soft last:border-b-0">
              {days.map((key, i) => {
                const c = civil(dayNumOfKey(key));
                const inMonth = c.m === month;
                const singles = items.filter((it) => !spans(it) && it.o.startKey === key);
                const barsHere = bars.filter((b) => b.from <= i && b.to >= i);
                const room = Math.max(0, slots - shownBarLanes);
                const hidden = Math.max(0, singles.length - room) + barsHere.filter((b) => b.lane >= shownBarLanes).length;
                return (
                  <button
                    key={key}
                    onClick={() => onPickDay(key)}
                    className={cn(
                      "flex min-h-0 flex-col overflow-hidden border-r border-kline-soft p-1.5 text-left last:border-r-0",
                      !inMonth && "bg-kraise/30",
                    )}
                  >
                    <span className="flex shrink-0 items-center justify-between">
                      <span
                        className={cn(
                          "flex items-center justify-center rounded-full px-1.5 text-[16px] font-bold tabular-nums",
                          snug ? "h-[25px] min-w-[25px]" : "h-[30px] min-w-[30px]",
                          key === todayKey ? "bg-kwater text-konwater" : inMonth ? "text-ktext" : "text-ksubtle",
                        )}
                      >
                        {c.d}
                      </span>
                      {hidden > 0 && <span className="pr-1 text-[14px] font-semibold text-kmute">{hidden} more</span>}
                    </span>
                    {/* room for the bar lanes drawn over the row */}
                    <span className="shrink-0" style={{ height: shownBarLanes * line }} />
                    <span className={cn("min-h-0 overflow-hidden", key < todayKey && "opacity-55")}>
                      {singles.slice(0, room).map((it) => (
                        <span key={it.o.key} className="flex items-center gap-1.5 truncate px-1 text-[14px] font-medium text-ktext" style={{ lineHeight: `${line}px` }}>
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.color }} />
                          <span className="truncate">{wallTitle(it.o.event)}</span>
                        </span>
                      ))}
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
                    className="cal-bar cal-bar--fine absolute rounded-[8px] text-[14px]"
                    style={
                      {
                        top: head + b.lane * line,
                        height: line - 2,
                        lineHeight: `${line - 2}px`,
                        left: `calc(${(b.from / 7) * 100}% + 3px)`,
                        width: `calc(${((b.to - b.from + 1) / 7) * 100}% - 6px)`,
                        "--tone": b.it.color,
                      } as CSSProperties
                    }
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

function ScheduleList({ items, todayKey, now, tz, onOpen }: { items: Item[]; todayKey: string; now: number; tz: string; onOpen: (it: Item) => void }) {
  const days = new Map<string, Item[]>();
  for (const it of items) {
    const k = it.o.startKey < todayKey ? todayKey : it.o.startKey; // still-going multi-day things sit on today
    if (!days.has(k)) days.set(k, []);
    days.get(k)!.push(it);
  }
  if (days.size === 0) return <KEmpty icon={CalendarDays} title="Nothing scheduled" hint="The next month is clear." />;
  return (
    <div className="space-y-3 pb-5">
      {[...days.entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, list], i) => {
          const today = key === todayKey;
          return (
            <section key={key} className={cn("tide-in flex rounded-[24px] bg-kpanel p-2 shadow-k ring-1", today ? "ring-kwater/45" : "ring-kline/50")} style={{ "--i": i } as CSSProperties}>
              <div className="flex w-[108px] shrink-0 flex-col items-center justify-center gap-0.5 py-2">
                <span className={cn("text-[16px] font-semibold leading-tight", today ? "text-kwater" : "text-kmute")}>
                  {today ? "Today" : key === addDays(todayKey, 1) ? "Tomorrow" : fmtKey(key, { weekday: "short" })}
                </span>
                <span className="font-display text-[30px] font-extrabold tabular-nums leading-none text-ktext">{civil(dayNumOfKey(key)).d}</span>
                <span className="text-[14px] font-medium leading-tight text-kmute">{fmtKey(key, { month: "short" })}</span>
              </div>
              <div className="min-w-0 flex-1">
                {list.map((it) => (
                  <button
                    key={it.o.key}
                    onClick={() => onOpen(it)}
                    className={cn("pressable flex min-h-[68px] w-full items-center gap-4 rounded-[18px] px-3 py-2.5 text-left", !it.o.allDay && Math.max(it.o.endMs, it.o.startMs + 1_800_000) < now && "opacity-50")}
                  >
                    <span className="w-[92px] shrink-0 text-right text-[17px] font-semibold tabular-nums text-kmute">{it.o.allDay ? "All day" : formatTimeInTz(it.o.startMs, tz)}</span>
                    <span className="w-1.5 shrink-0 self-stretch rounded-full" style={{ background: it.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-[20px] font-bold leading-tight text-ktext">{wallTitle(it.o.event)}</span>
                      <span className="mt-0.5 flex items-center gap-x-2 truncate text-[16px] leading-snug text-kmute">
                        <span className="truncate">{it.who.length ? it.who.map((m) => firstName(m.name)).join(", ") : "Everyone"}</span>
                        {it.o.event.location && !it.o.event.is_private && (
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <MapPin className="h-4 w-4 shrink-0" /> <span className="truncate">{it.o.event.location}</span>
                          </span>
                        )}
                      </span>
                    </span>
                    <MemberStack members={it.who} size={36} />
                  </button>
                ))}
              </div>
            </section>
          );
        })}
    </div>
  );
}

/** "6:30 – 7:45 PM" (the AM or PM once, when both ends share it). */
function timeRange(a: string, b: string): string {
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`;
}

/* ── Event sheet ────────────────────────────────────────────────────────────── */

/** Tap any event for the whole picture. Read aloud only on request (the speaker). */
function EventDetail({ item, now, tz, sourceName, onClose }: { item: Item; now: number; tz: string; sourceName: string | null; onClose: () => void }) {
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
      ? timeRange(formatTimeInTz(o.startMs, tz), formatTimeInTz(o.endMs, tz))
      : formatTimeInTz(o.startMs, tz);
  const inMin = Math.ceil((o.startMs - now) / 60_000);
  const soon = !o.allDay && inMin > 0 && inMin <= 12 * 60 ? untilLabel(inMin) : null;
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
          <span key={m.id} className="inline-flex items-center gap-2">
            <MemberAvatar member={m} size={34} /> {firstName(m.name)}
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
        <div className="flex items-start gap-4">
          {!priv && e.emoji ? <StepPic e={e.emoji} className="h-14 w-14 text-[44px]" /> : <span className="mt-1 w-2 shrink-0 self-stretch rounded-full" style={{ background: color }} />}
          <div className="min-w-0">
            <h2 id="event-title" className="flex items-center gap-2 break-words font-display text-[28px] font-bold leading-tight text-ktext">
              {priv && <Lock className="h-6 w-6 shrink-0 text-kmute" />}
              {wallTitle(e)}
            </h2>
            <p className="mt-1 text-[18px] font-medium leading-snug text-kmute">{dateStr}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[20px] font-semibold leading-snug tabular-nums text-ktext">
              {timeStr}
              {soon && <span className="rounded-full bg-kwater/14 px-2.5 py-0.5 text-[15px] font-bold text-kwater">{soon}</span>}
            </p>
            {sourceName && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-[15px] font-medium text-kmute">
                <Cloud className="h-4 w-4" /> From {sourceName}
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
      <div className="space-y-3.5 px-6 pb-6 pt-2">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-3 text-[18px] font-medium leading-snug text-ktext [&>svg]:h-5 [&>svg]:w-5">
            {r.node}
          </div>
        ))}
      </div>
    </KSheet>
  );
}
