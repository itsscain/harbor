import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Harbor 3 · P2b-2 — the calendars a family can put events in: Harbor itself (no source) or any
// connected Google calendar they can write to. `settings.calendar_default` picks where new events
// go (the editor's starting choice and the "+" quick add).

export type WritableCalendar = { id: string; name: string; color: string | null };

export async function writableCalendars(supabase: SupabaseClient<Database>, householdId: string): Promise<WritableCalendar[]> {
  const { data } = await supabase
    .from("calendar_sources")
    .select("id, name, color")
    .eq("household_id", householdId)
    .eq("kind", "google")
    .eq("read_only", false)
    .is("deleted_at", null)
    .order("sort_order")
    .order("created_at");
  return (data ?? []) as WritableCalendar[];
}

/** Where new events go: the family's pick when it's still a writable calendar, else Harbor. */
export function defaultCalendarId(settings: unknown, writable: WritableCalendar[]): string | null {
  const id = (settings as { calendar_default?: unknown } | null)?.calendar_default;
  return typeof id === "string" && writable.some((c) => c.id === id) ? id : null;
}

/** A calendar id from a form, only if it's one of the family's writable calendars. */
export function pickCalendar(value: unknown, writable: WritableCalendar[]): string | null {
  return typeof value === "string" && writable.some((c) => c.id === value) ? value : null;
}
