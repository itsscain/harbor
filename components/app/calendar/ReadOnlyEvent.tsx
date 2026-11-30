"use client";

import { CalendarDays, Lock, MapPin, Repeat, StickyNote, Users } from "lucide-react";
import { SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/primitives";
import { MiniAvatar } from "@/components/ui/Chips";
import type { KioskEvent } from "@/lib/kiosk/types";
import type { Member } from "@/lib/members";
import { ruleOf } from "@/lib/calendar/expand";
import { describeRRule } from "@/lib/calendar/rrule";
import { dayKeyInTz, formatInTz, formatTimeInTz } from "@/lib/tz";

/** An event from a subscribed calendar (school, iCloud, Outlook…): shown, not edited — it's
 *  changed where it comes from and updates here on its own. */
export function ReadOnlyEvent({
  event,
  startMs,
  endMs,
  allDay,
  who,
  sourceName,
  tz,
}: {
  event: KioskEvent;
  startMs: number;
  endMs: number;
  allDay: boolean;
  who: Member[];
  sourceName: string | null;
  tz: string;
}) {
  const close = useSheetClose();
  const rule = ruleOf(event);
  const date = formatInTz(startMs, tz, { weekday: "long", month: "long", day: "numeric" });
  const time = allDay ? "All day" : endMs > startMs ? `${formatTimeInTz(startMs, tz)} – ${formatTimeInTz(endMs, tz)}` : formatTimeInTz(startMs, tz);
  return (
    <div className="space-y-4 pb-1">
      <div>
        <p className="flex items-center gap-2 text-title text-fg">
          {event.is_private && <Lock className="h-4 w-4 text-fg-muted" />}
          {event.title}
        </p>
        <p className="mt-1 text-sm font-semibold text-accent">
          {date} · {time}
        </p>
      </div>
      <ul className="space-y-2.5 text-[15px] text-fg">
        <li className="flex items-center gap-2.5">
          {who.length ? (
            <span className="flex flex-wrap items-center gap-2">
              {who.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1.5">
                  <MiniAvatar kid={{ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }} size={24} /> {m.name}
                </span>
              ))}
            </span>
          ) : (
            <>
              <Users className="h-4 w-4 text-fg-muted" /> Whole family
            </>
          )}
        </li>
        {event.location && (
          <li className="flex items-center gap-2.5">
            <MapPin className="h-4 w-4 shrink-0 text-fg-muted" /> {event.location}
          </li>
        )}
        {rule && (
          <li className="flex items-center gap-2.5">
            <Repeat className="h-4 w-4 shrink-0 text-fg-muted" /> {describeRRule(rule, dayKeyInTz(Date.parse(event.starts_at), event.tzid || tz))}
          </li>
        )}
        {event.notes && (
          <li className="flex items-start gap-2.5">
            <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" /> <span className="whitespace-pre-line">{event.notes}</span>
          </li>
        )}
      </ul>
      <p className="flex items-center gap-2 rounded-xl bg-surface-2 px-3.5 py-3 text-sm text-fg-muted">
        <CalendarDays className="h-4 w-4 shrink-0" />
        From {sourceName ?? "a subscribed calendar"} — change it there and it updates here on its own.
      </p>
      <SheetActions>
        <Button size="lg" variant="secondary" className="w-full sm:w-auto" onClick={() => close?.()}>
          Done
        </Button>
      </SheetActions>
    </div>
  );
}
