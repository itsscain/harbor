import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { CalendarsView, type SourceRow } from "@/components/app/calendars/CalendarsView";
import { toMembers } from "@/lib/members";

export const metadata = { title: "Calendars" };
export const dynamic = "force-dynamic";

// Calendars (Harbor 3) — the calendars that feed the family calendar: Google, and any calendar
// with a subscription link (Apple iCloud, Outlook, school and team apps). Read-only on the wall.
export default async function CalendarsPage() {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Calendars" subtitle="No household yet." />;
  const supabase = await createClient();
  const [{ data: sources }, { data: kids }, { data: people }, { data: gcal }] = await Promise.all([
    supabase
      .from("calendar_sources")
      .select("id, kind, name, color, default_assignee_ids, show_on_wall, busy_only, health, last_error, last_synced_at, event_count")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    supabase.from("children").select("id, name, avatar, photo_url, color, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("people").select("id, name, avatar, photo_url, color, role, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("google_calendar").select("connected_email, last_synced_at").eq("household_id", household.id).maybeSingle(),
  ]);

  // Where each link points (just the site — the full link can hold a private token and is never
  // sent back to a browser).
  const hosts = new Map<string, string>();
  try {
    const ids = (sources ?? []).map((s) => s.id);
    if (ids.length) {
      const { data } = await createAdminClient().from("calendar_secrets").select("source_id, url, updated_at").in("source_id", ids);
      for (const r of data ?? []) {
        try {
          if (r.url) hosts.set(r.source_id, new URL(r.url).hostname.replace(/^www\./, ""));
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* keyless local dev */
  }

  const rows: SourceRow[] = (sources ?? []).map((s) => ({
    id: s.id,
    kind: s.kind as "ics" | "google",
    name: s.name,
    color: s.color,
    who: s.default_assignee_ids ?? [],
    showOnWall: s.show_on_wall,
    busyOnly: s.busy_only,
    health: s.health as SourceRow["health"],
    lastError: s.last_error,
    lastSyncedAt: s.last_synced_at,
    eventCount: s.event_count,
    host: hosts.get(s.id) ?? null,
  }));

  return (
    <>
      <PageHeader title="Calendars" subtitle="Bring in iCloud, Outlook, school and team calendars — they show on the wall in their own color." />
      <CalendarsView
        sources={rows}
        members={toMembers({ children: kids ?? [], people: people ?? [] })}
        google={{ email: gcal?.connected_email ?? null, lastSyncedAt: gcal?.last_synced_at ?? null }}
      />
    </>
  );
}
