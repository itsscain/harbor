import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { CalendarsView, type SourceRow, type AccountRow } from "@/components/app/calendars/CalendarsView";
import { toMembers } from "@/lib/members";
import { isGoogleConfigured } from "@/lib/google/oauth";
import { defaultCalendarId } from "@/lib/calendar/writable";
import { GuideLink } from "@/components/app/help/GuideLink";

export const metadata = { title: "Calendars" };
export const dynamic = "force-dynamic";

// Calendars (Harbor 3) — the calendars that feed the family calendar: connected Google accounts
// (two-way) and any calendar with a subscription link (Apple iCloud, Outlook, school and team
// apps — read-only).
export default async function CalendarsPage({ searchParams }: { searchParams: Promise<{ google?: string; account?: string }> }) {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Calendars" subtitle="No household yet." />;
  const { google, account } = await searchParams;
  const supabase = await createClient();
  const [{ data: sources }, { data: accounts }, { data: kids }, { data: people }] = await Promise.all([
    supabase
      .from("calendar_sources")
      .select("id, kind, name, color, default_assignee_ids, show_on_wall, busy_only, read_only, health, last_error, last_synced_at, event_count, account_id")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    supabase.from("calendar_accounts").select("id, email, health").eq("household_id", household.id).order("created_at"),
    supabase.from("children").select("id, name, avatar, photo_url, color, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("people").select("id, name, avatar, photo_url, color, role, sort_order").eq("household_id", household.id).is("deleted_at", null),
  ]);

  // Where each link points (just the site — the full link can hold a private token and is never
  // sent back to a browser).
  const hosts = new Map<string, string>();
  try {
    const ids = (sources ?? []).filter((s) => s.kind === "ics").map((s) => s.id);
    if (ids.length) {
      const { data } = await createAdminClient().from("calendar_secrets").select("source_id, url").in("source_id", ids);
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

  const emailOf = new Map((accounts ?? []).map((a) => [a.id, a.email]));
  const rows: SourceRow[] = (sources ?? []).map((s) => ({
    id: s.id,
    kind: s.kind as "ics" | "google",
    name: s.name,
    color: s.color,
    who: s.default_assignee_ids ?? [],
    showOnWall: s.show_on_wall,
    busyOnly: s.busy_only,
    readOnly: s.read_only,
    health: s.health as SourceRow["health"],
    lastError: s.last_error,
    lastSyncedAt: s.last_synced_at,
    eventCount: s.event_count,
    host: s.kind === "google" ? (s.account_id ? (emailOf.get(s.account_id) ?? null) : null) : (hosts.get(s.id) ?? null),
    accountId: s.account_id,
  }));
  const writable = rows.filter((r) => r.kind === "google" && !r.readOnly).map((r) => ({ id: r.id, name: r.name, color: r.color }));
  const accountRows: AccountRow[] = (accounts ?? []).map((a) => ({ id: a.id, email: a.email, health: a.health as AccountRow["health"] }));

  return (
    <>
      <PageHeader title="Calendars" subtitle="Each one shows on the wall in its own color." actions={<GuideLink guide="calendars" />} />
      <CalendarsView
        sources={rows}
        accounts={accountRows}
        members={toMembers({ children: kids ?? [], people: people ?? [] })}
        googleConfigured={isGoogleConfigured()}
        newEventCalendar={defaultCalendarId(household.settings, writable)}
        writable={writable}
        status={google ?? null}
        openAccount={account && accountRows.some((a) => a.id === account) ? account : null}
      />
    </>
  );
}
