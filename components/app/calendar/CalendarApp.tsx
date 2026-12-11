"use client";

import { useMemo, useOptimistic, useState } from "react";
import { ChevronLeft, ChevronRight, Lock, MapPin, Plus, Repeat } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/primitives";
import { MiniAvatar, type ChipChild } from "@/components/ui/Chips";
import { EventEditor } from "./EventEditor";
import { ReadOnlyEvent } from "./ReadOnlyEvent";
import { eventsInRange, isRecurring, type Occurrence } from "@/lib/calendar/expand";
import { civil, dayNumOfKey, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";
import { blankEvent, editorFromEvent, type EditorEvent } from "@/lib/calendar/editor";
import { eventInvolves, eventMembers, memberMap, type Member } from "@/lib/members";
import { formatTimeInTz } from "@/lib/tz";
import type { KioskEvent } from "@/lib/kiosk/types";
import { Pic } from "@/components/ui/Pic";
import { cn } from "@/lib/cn";

type View = "month" | "week" | "list";
type Item = { o: Occurrence<KioskEvent>; who: Member[]; color: string };

const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const DOW_LONG = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const addDays = (k: string, n: number) => keyOfDay(dayNumOfKey(k) + n);
const weekStart = (k: string) => addDays(k, -weekdayOf(dayNumOfKey(k)));
function fmtKey(k: string, opts: Intl.DateTimeFormatOptions) {
  const c = civil(dayNumOfKey(k));
  return new Date(Date.UTC(c.y, c.m - 1, c.d, 12)).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
}

/** The phone's Calendar (Harbor 3): the family's whole calendar — everyone's events in their
 *  colors, repeats expanded — with a person filter, and every event one tap from editing. */
export function CalendarApp({
  events,
  members,
  tz,
  todayKey,
  nowMs,
  sources = [],
  calendars = [],
  defaultCalendar = null,
}: {
  events: KioskEvent[];
  members: Member[];
  tz: string;
  todayKey: string;
  nowMs: number;
  /** Outside calendars (for "From …" on their read-only events). */
  sources?: { id: string; name: string }[];
  /** Connected Google calendars the family can write to, and where new events go. */
  calendars?: { id: string; name: string; color: string | null }[];
  defaultCalendar?: string | null;
}) {
  const [view, setView] = useState<View>("month");
  const [selected, setSelected] = useState(todayKey);
  const [monthKey, setMonthKey] = useState(todayKey.slice(0, 7) + "-01");
  const [filter, setFilter] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditorEvent | null>(null);
  const [viewing, setViewing] = useState<Item | null>(null);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, key) => [...cur, key]);
  const byId = useMemo(() => memberMap(members), [members]);
  const chips: ChipChild[] = members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }));

  const c = civil(dayNumOfKey(monthKey));
  const gridStart = weekStart(monthKey);
  const weeks = Math.ceil((weekdayOf(dayNumOfKey(monthKey)) + new Date(Date.UTC(c.y, c.m, 0)).getUTCDate()) / 7);
  const range: [string, string] =
    view === "month" ? [gridStart, addDays(gridStart, weeks * 7 - 1)] : view === "week" ? [weekStart(selected), addDays(weekStart(selected), 6)] : [todayKey, addDays(todayKey, 45)];

  const items = useMemo<Item[]>(
    () =>
      eventsInRange(events, range[0], range[1], tz)
        .filter((o) => !gone.includes(o.key))
        .map((o) => {
          const who = eventMembers(o.event, members, byId);
          return { o, who, color: who[0]?.color ?? o.event.color ?? "#56c7e0" };
        })
        .filter((it) => !filter || eventInvolves(it.o.event, it.who, filter)),
    [events, range[0], range[1], tz, members, byId, filter, gone], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const onDay = (k: string) => items.filter((it) => it.o.startKey <= k && it.o.endKey >= k);

  // Events from a read-only calendar (a subscription link, a view-only Google calendar) open as
  // details; Harbor's own and writable Google events open the editor.
  const open = (it: Item) =>
    it.o.event.read_only ? setViewing(it) : setEditing(editorFromEvent(it.o.event, it.o.recurrenceKey ?? it.o.startKey, tz));
  const add = () => setEditing(blankEvent(selected, nowMs, tz, filter ? [filter] : [], defaultCalendar));

  const shiftMonth = (dir: number) => {
    const m = c.m - 1 + dir;
    const y = c.y + Math.floor(m / 12);
    setMonthKey(`${y}-${String((((m % 12) + 12) % 12) + 1).padStart(2, "0")}-01`);
  };

  return (
    <div className="pb-24">
      {/* Who */}
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <FilterChip on={filter === null} onClick={() => setFilter(null)} label="Everyone" />
        {members.map((m) => (
          <FilterChip
            key={m.id}
            on={filter === m.id}
            onClick={() => setFilter(filter === m.id ? null : m.id)}
            label={m.name}
            avatar={<MiniAvatar kid={{ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }} size={26} />}
            color={m.color}
          />
        ))}
      </div>

      {/* View + navigation */}
      {/* phones: the view switch on its own row above the month/week navigation */}
      <div className="mb-3 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1">
          {view === "month" && (
            <>
              <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month" className="tap grid h-10 w-10 place-items-center rounded-xl text-fg-muted hover:bg-surface-2">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h2 className="min-w-[9.5rem] text-center text-title text-fg">
                {MONTHS[c.m - 1]} {c.y}
              </h2>
              <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month" className="tap grid h-10 w-10 place-items-center rounded-xl text-fg-muted hover:bg-surface-2">
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          {view === "week" && (
            <>
              <button type="button" onClick={() => setSelected(addDays(selected, -7))} aria-label="Previous week" className="tap grid h-10 w-10 place-items-center rounded-xl text-fg-muted hover:bg-surface-2">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h2 className="text-title text-fg">
                {fmtKey(range[0], { month: "short", day: "numeric" })} – {fmtKey(range[1], { month: "short", day: "numeric" })}
              </h2>
              <button type="button" onClick={() => setSelected(addDays(selected, 7))} aria-label="Next week" className="tap grid h-10 w-10 place-items-center rounded-xl text-fg-muted hover:bg-surface-2">
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          {view === "list" && <h2 className="text-title text-fg">Coming up</h2>}
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1 sm:flex sm:items-center" role="tablist" aria-label="Calendar view">
          {(["month", "week", "list"] as View[]).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn("min-h-10 rounded-lg px-3.5 text-sm font-semibold capitalize transition", view === v ? "bg-surface text-fg shadow-card" : "text-fg-muted")}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      {(selected !== todayKey || monthKey.slice(0, 7) !== todayKey.slice(0, 7)) && view !== "list" && (
        <button
          type="button"
          onClick={() => {
            setSelected(todayKey);
            setMonthKey(todayKey.slice(0, 7) + "-01");
          }}
          className="mb-3 text-sm font-semibold text-accent"
        >
          Back to today
        </button>
      )}

      {view === "month" && (
        <>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="grid grid-cols-7 border-b border-line text-center text-xs font-bold text-fg-muted">
              {DOW.map((d, i) => (
                <div key={i} className="py-2">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {Array.from({ length: weeks * 7 }, (_, i) => {
                const k = addDays(gridStart, i);
                const day = civil(dayNumOfKey(k));
                const list = onDay(k);
                const inMonth = day.m === c.m;
                const isSel = k === selected;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelected(k)}
                    aria-label={`${fmtKey(k, { weekday: "long", month: "long", day: "numeric" })}, ${list.length} events`}
                    aria-pressed={isSel}
                    className={cn(
                      "flex min-h-[3.5rem] flex-col items-center gap-1 border-b border-r border-line/60 px-0.5 py-1.5 transition md:min-h-[6.5rem] md:items-stretch",
                      (i + 1) % 7 === 0 && "border-r-0",
                      !inMonth && "bg-surface-2/50",
                      isSel && "bg-accent/10",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-7 w-7 place-items-center self-center rounded-full text-sm font-semibold tabular-nums md:self-start",
                        k === todayKey ? "bg-accent text-accent-fg" : inMonth ? "text-fg" : "text-fg-subtle",
                      )}
                    >
                      {day.d}
                    </span>
                    {/* phones: dots · wider screens: titles */}
                    <span className="flex gap-0.5 md:hidden">
                      {list.slice(0, 3).map((it) => (
                        <span key={it.o.key} className="h-1.5 w-1.5 rounded-full" style={{ background: it.color }} />
                      ))}
                    </span>
                    <span className="hidden min-w-0 space-y-0.5 md:block">
                      {list.slice(0, 3).map((it) => (
                        <span key={it.o.key} className="block truncate rounded px-1 text-left text-[11px] font-semibold leading-[18px] text-fg" style={{ background: it.color + "26" }}>
                          {it.o.event.title}
                        </span>
                      ))}
                      {list.length > 3 && <span className="block px-1 text-left text-[10px] font-bold text-fg-muted">+{list.length - 3} more</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <DayList
            title={selected === todayKey ? "Today" : fmtKey(selected, { weekday: "long", month: "long", day: "numeric" })}
            items={onDay(selected)}
            tz={tz}
            onOpen={open}
          />
        </>
      )}

      {view === "week" &&
        Array.from({ length: 7 }, (_, i) => addDays(range[0], i)).map((k) => (
          <DayList
            key={k}
            title={`${DOW_LONG[weekdayOf(dayNumOfKey(k))]} ${civil(dayNumOfKey(k)).d}${k === todayKey ? " · Today" : ""}`}
            items={onDay(k)}
            tz={tz}
            onOpen={open}
            compact
          />
        ))}

      {view === "list" &&
        (() => {
          const days = [...new Set(items.map((it) => (it.o.startKey < todayKey ? todayKey : it.o.startKey)))].sort();
          if (!days.length) return <p className="rounded-2xl border border-dashed border-line bg-surface p-5 text-sm text-fg-muted">Nothing on the calendar yet.</p>;
          return days.map((k) => (
            <DayList
              key={k}
              title={k === todayKey ? "Today" : k === addDays(todayKey, 1) ? "Tomorrow" : fmtKey(k, { weekday: "long", month: "short", day: "numeric" })}
              items={items.filter((it) => (it.o.startKey < todayKey ? todayKey : it.o.startKey) === k)}
              tz={tz}
              onOpen={open}
              compact
            />
          ));
        })()}

      {/* New event */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 flex justify-end px-4 lg:bottom-8 lg:pl-64">
        <Button onClick={add} className="pointer-events-auto shadow-pop">
          <Plus className="h-5 w-5" /> Event
        </Button>
      </div>

      <Sheet open={!!viewing} onClose={() => setViewing(null)} title="Event">
        {viewing && (
          <ReadOnlyEvent
            event={viewing.o.event}
            startMs={viewing.o.startMs}
            endMs={viewing.o.endMs}
            allDay={viewing.o.allDay}
            who={viewing.who}
            sourceName={sources.find((s) => s.id === viewing.o.event.source_id)?.name ?? null}
            tz={tz}
          />
        )}
      </Sheet>

      <Sheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? (editing.isSeries ? "Edit repeating event" : "Edit event") : "New event"}
      >
        {editing && (
          <EventEditor
            key={(editing.id ?? "new") + (editing.occurrence ?? "")}
            initial={editing}
            members={chips}
            calendars={calendars}
            onDeleted={() => {
              const key = editing.id && editing.isSeries && editing.occurrence ? `${editing.id}:${editing.occurrence}` : (editing.id ?? "");
              if (key) hide(key);
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function FilterChip({ on, onClick, label, avatar, color }: { on: boolean; onClick: () => void; label: string; avatar?: React.ReactNode; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "tap flex min-h-10 shrink-0 items-center gap-2 rounded-full border text-sm font-semibold transition",
        avatar ? "py-1 pl-1 pr-3.5" : "px-4",
        on ? "border-transparent text-fg" : "border-line bg-surface text-fg-muted",
      )}
      style={on ? { background: (color ?? "#56c7e0") + "2e", boxShadow: `inset 0 0 0 2px ${color ?? "#56c7e0"}` } : undefined}
    >
      {avatar}
      {label}
    </button>
  );
}

function DayList({ title, items, tz, onOpen, compact = false }: { title: string; items: Item[]; tz: string; onOpen: (it: Item) => void; compact?: boolean }) {
  return (
    <section className={compact ? "mt-4" : "mt-5"}>
      <h3 className="mb-2 text-sm font-bold text-fg-muted">{title}</h3>
      {items.length === 0 ? (
        compact ? (
          <p className="px-1 text-sm text-fg-subtle">Nothing planned</p>
        ) : (
          <p className="rounded-2xl border border-dashed border-line bg-surface px-4 py-4 text-sm text-fg-muted">Nothing planned — tap “New event” to add something.</p>
        )
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {items.map((it) => {
            const e = it.o.event;
            return (
              <li key={it.o.key}>
                <button type="button" onClick={() => onOpen(it)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2">
                  <span className="w-[4.25rem] shrink-0 text-sm font-semibold tabular-nums text-fg-muted">
                    {it.o.allDay ? "All day" : formatTimeInTz(it.o.startMs, tz)}
                  </span>
                  <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: it.color }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 truncate font-semibold text-fg">
                      {e.is_private && <Lock className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-label="Private" />}
                      {e.emoji && <Pic e={e.emoji} className="h-5 w-5" />}
                      <span className="truncate">{e.title}</span>
                    </span>
                    <span className="flex items-center gap-1.5 truncate text-sm text-fg-muted">
                      <span className="truncate">{it.who.length ? it.who.map((m) => m.name).join(", ") : "Whole family"}</span>
                      {isRecurring(e) && <Repeat className="h-3.5 w-3.5 shrink-0" aria-label="Repeats" />}
                      {e.location && (
                        <>
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{e.location}</span>
                        </>
                      )}
                    </span>
                  </span>
                  <span className="flex shrink-0 -space-x-2">
                    {it.who.slice(0, 3).map((m) => (
                      <span key={m.id} className="rounded-full ring-2 ring-surface">
                        <MiniAvatar kid={{ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }} size={26} />
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
