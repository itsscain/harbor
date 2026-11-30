import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { CalendarApp } from "@/components/app/calendar/CalendarApp";
import { toMembers } from "@/lib/members";
import { dayKeyInTz, tzFromSettings } from "@/lib/tz";
import type { KioskEvent } from "@/lib/kiosk/types";
import { defaultCalendarId } from "@/lib/calendar/writable";

export const metadata = { title: "Calendar" };
export const dynamic = "force-dynamic";

const COLS =
  "id, title, emoji, location, notes, starts_at, ends_at, all_day, child_id, assignee_ids, rrule, recurrence_rule, exdates, tzid, recurrence_parent_id, recurrence_date, is_countdown, is_private, color, person_label, responsible_label, source_id, origin, read_only";

/** The request's "now" and the window of rows worth loading around it. */
function windowNow() {
  const now = Date.now();
  return { now, since: new Date(now - 90 * 86_400_000).toISOString(), until: new Date(now + 400 * 86_400_000).toISOString() };
}

// Calendar (Harbor 3) — everyone's events in one place, in their colors, repeats and all. Tap
// anything to change it (this date, this and later, or every date); the wall updates in a second.
export default async function CalendarPage() {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Calendar" subtitle="No household yet." />;
  const supabase = await createClient();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  const { now, since, until } = windowNow();

  const [{ data: events }, { data: kids }, { data: people }, { data: sources }] = await Promise.all([
    supabase
      .from("events")
      .select(COLS)
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .lte("starts_at", until)
      // repeating series reach forward from long ago; one-offs only matter recently
      .or(`rrule.not.is.null,recurrence_rule.not.is.null,starts_at.gte.${since}`)
      .order("starts_at")
      .limit(2000),
    supabase.from("children").select("id, name, avatar, photo_url, color, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("people").select("id, name, avatar, photo_url, color, role, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("calendar_sources").select("id, name, kind, color, read_only, deleted_at").eq("household_id", household.id),
  ]);

  const members = toMembers({ children: kids ?? [], people: people ?? [] });
  // Google calendars the family can put events in (the editor's "Calendar" choice).
  const writable = (sources ?? [])
    .filter((x) => x.kind === "google" && !x.read_only && !x.deleted_at)
    .map((x) => ({ id: x.id, name: x.name, color: x.color }));

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Everyone's plans in one place — tap anything to change it."
        actions={
          <Link href="/app/calendars" className="tap inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-fg">
            <CalendarPlus className="h-4 w-4" /> Calendars
          </Link>
        }
      />
      <CalendarApp
        events={(events ?? []) as unknown as KioskEvent[]}
        members={members}
        tz={tz}
        todayKey={dayKeyInTz(now, tz)}
        nowMs={now}
        sources={sources ?? []}
        calendars={writable}
        defaultCalendar={defaultCalendarId(household.settings, writable)}
      />
    </>
  );
}
