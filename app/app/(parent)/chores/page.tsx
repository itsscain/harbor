import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { ChoresApp, type ChoreRow, type ChoreToday } from "@/components/app/chores/ChoresApp";
import { toMembers } from "@/lib/members";
import { dayKeyInTz, tzFromSettings } from "@/lib/tz";
import { canClaim, choreIsFor, choreMode, choreRunsOn } from "@/lib/kiosk/chores";
import type { KioskChore } from "@/lib/kiosk/types";

export const metadata = { title: "Chores" };
export const dynamic = "force-dynamic";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function daysLabel(days: number[] | null, due: string | null): string {
  if (due) {
    const d = new Date(`${due}T12:00:00Z`);
    return `Once · ${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}`;
  }
  if (!days || days.length === 0 || days.length === 7) return "Every day";
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return "Weekdays";
  if (days.length === 2 && days.includes(0) && days.includes(6)) return "Weekends";
  return days.map((d) => WEEKDAYS[d]).join(", ");
}

/** Today in the family zone (a helper, so the page render stays pure). */
function todayIn(tz: string): string {
  return dayKeyInTz(new Date(), tz);
}

// Chores (Harbor 3) — everyone's chores in one place: kids and grown-ups, "take turns", and
// "whoever gets to it". Tick things off for anyone; the wall updates in a second.
export default async function ChoresPage() {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Chores" subtitle="No household yet." />;
  const supabase = await createClient();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  const today = todayIn(tz);
  const [{ data: chores }, { data: kids }, { data: people }, { data: marks }] = await Promise.all([
    supabase
      .from("chores")
      .select("id, child_id, title, icon, points, days_of_week, rotation_member_ids, assignee_ids, assign_mode, due_date, requires_approval, active, sort_order")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .order("sort_order"),
    supabase.from("children").select("id, name, avatar, photo_url, color, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("people").select("id, name, avatar, photo_url, color, role, sort_order").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("chore_completions").select("chore_id, member_id").eq("household_id", household.id).eq("day", today).is("deleted_at", null),
  ]);
  const members = toMembers({ children: kids ?? [], people: people ?? [] });
  const ids = new Set(members.map((m) => m.id));
  const list = (chores ?? []) as unknown as (KioskChore & { requires_approval: boolean | null })[];

  const rows: ChoreRow[] = list.map((c) => ({
    id: c.id,
    title: c.title,
    icon: c.icon,
    points: c.points,
    who: (c.assignee_ids ?? []).filter((id) => ids.has(id)),
    mode: choreMode(c),
    days: c.days_of_week,
    dueDate: c.due_date ?? null,
    requiresApproval: c.requires_approval === true,
    when: daysLabel(c.days_of_week, c.due_date ?? null),
    active: c.active,
  }));

  const doneBy = new Map<string, string[]>();
  for (const m of marks ?? []) doneBy.set(m.chore_id, [...(doneBy.get(m.chore_id) ?? []), m.member_id]);
  const todays: ChoreToday = {
    members: members
      .map((m) => ({
        memberId: m.id,
        chores: list.filter((c) => choreRunsOn(c, today) && choreIsFor(c, m.id, ids, today)).map((c) => c.id),
      }))
      .filter((x) => x.chores.length > 0),
    anyone: list.filter((c) => choreRunsOn(c, today) && choreMode(c) === "anyone").map((c) => c.id),
    claimers: Object.fromEntries(
      list.filter((c) => choreMode(c) === "anyone").map((c) => [c.id, members.filter((m) => canClaim(c, m.id, ids)).map((m) => m.id)]),
    ),
    done: Object.fromEntries(doneBy),
  };

  return (
    <>
      <PageHeader title="Chores" subtitle="Everyone's chores — kids and grown-ups. Tick them off here or on the wall." />
      <ChoresApp chores={rows} members={members} today={todays} />
    </>
  );
}
