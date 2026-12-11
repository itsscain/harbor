import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { captureError } from "@/lib/observability";
import { runsToday } from "@/lib/kiosk/calendar";
import { LATE_WINDOW_MIN, WALL_QUIET_MIN, doneWords, lateAlertOn, lateIsNews, lateWords, routineStanding, type LateRoutine } from "@/lib/late";
import { dayKeyInTz, formatInTz, formatTimeInTz, minutesIntoDayInTz, tzFromSettings, wallTimeToUtcMs } from "@/lib/tz";
import { claimOnce } from "./cron";
import { notify } from "./dispatch";

// "June: Morning pills is past its time." — for whoever looks after a grown-up or a grandparent.
// Run by the pulse (every 15 minutes). The rule and the words are in lib/late.ts; this reads the
// family's day, sends each alert ONCE per person, routine and day (notification_dispatch_log),
// and, when a routine it called late gets finished the same day, says so once ("…is done").
// Each parent's own switch ("A grown-up's routine runs late") and quiet hours apply in notify().
// Harbor is an organizer: it reports what has and hasn't been checked off, nothing more.

export type LateSend = { household: string; person: string; routine: string; kind: "late" | "done"; title: string; body: string };

type PersonRow = { id: string; household_id: string; name: string; role: string | null; settings: unknown; profile_id: string | null };
type RoutineRow = LateRoutine & { person_id: string | null; days_of_week: number[] | null };

/** `householdId` limits it to one family and `dryRun` only reports what would be sent (both for
 *  testing against the demo family). */
export async function sendLateRoutineAlerts(admin: SupabaseClient, now = new Date(), opts: { householdId?: string; dryRun?: boolean } = {}): Promise<{ late: number; done: number; sent: LateSend[] }> {
  const sent: LateSend[] = [];
  const result = () => ({ late: sent.filter((s) => s.kind === "late").length, done: sent.filter((s) => s.kind === "done").length, sent });

  // Only a grown-up's routine with a time of day can run late.
  const { data: routineRows } = await admin
    .from("routines")
    .select("id, person_id, name, days_of_week, start_time, end_time, routine_steps(id, label, order_index, deleted_at)")
    .not("person_id", "is", null)
    .not("start_time", "is", null)
    .not("end_time", "is", null)
    .eq("active", true)
    .is("deleted_at", null);
  const routines: RoutineRow[] = (routineRows ?? []).map((r) => ({
    id: r.id as string,
    person_id: r.person_id as string | null,
    name: r.name as string,
    days_of_week: r.days_of_week as number[] | null,
    start_time: r.start_time as string | null,
    end_time: r.end_time as string | null,
    steps: ((r.routine_steps ?? []) as { id: string; label: string; order_index: number; deleted_at: string | null }[]).filter((s) => !s.deleted_at),
  }));
  const personIds = [...new Set(routines.map((r) => r.person_id).filter((id): id is string => !!id))];
  if (personIds.length === 0) return result();

  let peopleQuery = admin.from("people").select("id, household_id, name, role, settings, profile_id").in("id", personIds).is("deleted_at", null);
  if (opts.householdId) peopleQuery = peopleQuery.eq("household_id", opts.householdId);
  const { data: peopleRows } = await peopleQuery;
  const people = ((peopleRows ?? []) as PersonRow[]).filter(lateAlertOn);
  if (people.length === 0) return result();

  const { data: households } = await admin.from("households").select("id, settings").in("id", [...new Set(people.map((p) => p.household_id))]);

  for (const hh of households ?? []) {
    try {
      const tz = tzFromSettings(hh.settings as Record<string, unknown> | null);
      const nowMs = now.getTime();
      const nowMin = minutesIntoDayInTz(now, tz);
      const todayKey = dayKeyInTz(now, tz);
      const startOf = (dayKey: string) => wallTimeToUtcMs(`${dayKey}T00:00`, tz);
      // Today — and for the first two hours of the day, last night too (a routine due by 11:50 PM).
      const days = [{ key: todayKey, nowMin, from: startOf(todayKey), to: Infinity }];
      if (nowMin < LATE_WINDOW_MIN) {
        const yesterday = dayKeyInTz(wallTimeToUtcMs(`${todayKey}T12:00`, tz) - 86_400_000, tz);
        days.push({ key: yesterday, nowMin: nowMin + 1440, from: startOf(yesterday), to: startOf(todayKey) });
      }
      const mine = people.filter((p) => p.household_id === hh.id);
      const { data: doneRows } = await admin
        .from("person_completions")
        .select("person_id, step_id, created_at")
        .eq("household_id", hh.id)
        .in("person_id", mine.map((p) => p.id))
        .gte("created_at", new Date(days[days.length - 1].from).toISOString());

      // Asked once per family, and only if there's something to say: has the wall gone quiet?
      let wallSeen: string | null | undefined;
      const wallLastSeen = async (): Promise<string | null> => {
        if (wallSeen !== undefined) return wallSeen;
        const { data: walls } = await admin.from("device_pairings").select("last_synced_at").eq("household_id", hh.id).eq("kind", "wall").eq("status", "paired");
        const last = Math.max(0, ...(walls ?? []).map((w) => (w.last_synced_at ? Date.parse(w.last_synced_at as string) : 0)));
        if (!last || nowMs - last < WALL_QUIET_MIN * 60_000) return (wallSeen = null);
        return (wallSeen = dayKeyInTz(last, tz) === todayKey ? `at ${formatTimeInTz(last, tz)}` : `on ${formatInTz(last, tz, { month: "short", day: "numeric" })}`);
      };
      /** To the person themself in their own words, and to everyone else by name. */
      const tell = async (p: PersonRow, routineId: string, words: (name: string | null) => { title: string; body: string }, tier?: number) => {
        const base = { householdId: hh.id as string, category: "grownups" as const, route: "/app", tagKey: `${p.id}:${routineId}`, ...(tier ? { tier } : {}) };
        if (p.profile_id) await notify({ ...base, ...words(null), parentIds: [p.profile_id] });
        await notify({ ...base, ...words(p.name), ...(p.profile_id ? { exceptParentIds: [p.profile_id] } : {}) });
      };

      for (const day of days) {
        const noon = new Date(wallTimeToUtcMs(`${day.key}T12:00`, tz));
        for (const p of mine) {
          const todays = routines.filter((r) => r.person_id === p.id && runsToday(r.days_of_week, tz, noon));
          if (todays.length === 0) continue;
          const at = new Map<string, number>(); // step → when it was checked off that day
          for (const d of doneRows ?? []) {
            const t = Date.parse(d.created_at as string);
            if (d.person_id === p.id && d.step_id && t >= day.from && t < day.to) at.set(d.step_id as string, t);
          }
          const { late, finished } = routineStanding(todays, new Set(at.keys()), day.nowMin);
          const doseKey = `${day.key}:${p.id}`;

          for (const f of late.filter(lateIsNews)) {
            const words = (name: string | null, seen: string | null) => lateWords(name, f, seen);
            if (opts.dryRun) {
              const { data: had } = await admin.from("notification_dispatch_log").select("id").eq("household_id", hh.id).eq("kind", "late").eq("entity_id", f.routineId).eq("dose_key", doseKey).limit(1);
              if (!had?.length) sent.push({ household: hh.id as string, person: p.name, routine: f.routineName, kind: "late", ...words(p.name, await wallLastSeen()) });
              continue;
            }
            if (!(await claimOnce(admin, hh.id as string, "late", f.routineId, doseKey))) continue;
            const seen = await wallLastSeen();
            await tell(p, f.routineId, (name) => words(name, seen));
            sent.push({ household: hh.id as string, person: p.name, routine: f.routineName, kind: "late", ...words(p.name, seen) });
          }

          // A routine Harbor called late that's finished now: say so, once.
          if (finished.length === 0) continue;
          const { data: called } = await admin.from("notification_dispatch_log").select("entity_id").eq("household_id", hh.id).eq("kind", "late").eq("dose_key", doseKey).in("entity_id", finished);
          for (const row of called ?? []) {
            const r = todays.find((x) => x.id === row.entity_id);
            if (!r) continue;
            const last = Math.max(...r.steps.map((s) => at.get(s.id) ?? 0));
            const words = (name: string | null) => doneWords(name, r.name, last ? formatTimeInTz(last, tz) : null);
            if (opts.dryRun) {
              const { data: had } = await admin.from("notification_dispatch_log").select("id").eq("household_id", hh.id).eq("kind", "late_done").eq("entity_id", r.id).eq("dose_key", doseKey).limit(1);
              if (!had?.length) sent.push({ household: hh.id as string, person: p.name, routine: r.name, kind: "done", ...words(p.name) });
              continue;
            }
            if (!(await claimOnce(admin, hh.id as string, "late_done", r.id, doseKey))) continue;
            await tell(p, r.id, words, 3);
            sent.push({ household: hh.id as string, person: p.name, routine: r.name, kind: "done", ...words(p.name) });
          }
        }
      }
    } catch (e) {
      captureError(e, { area: "late-routines", household: hh.id as string });
    }
  }
  return result();
}
