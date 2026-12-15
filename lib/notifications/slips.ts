import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notify } from "./dispatch";
import { claimOnce } from "./cron";
import { firstName } from "@/lib/members";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz, tzFromSettings } from "@/lib/tz";
import { SLIP_WINDOW_DAYS, goodDayOf, readSlipSettings, slipsAllowed, tallyDay, type Slip } from "@/lib/slips";

// What the pulse does for slips and the bin, every 15 minutes (rules: lib/slips.ts).
//
// 1. THE BIN. A thing whose time has come is marked back (the walls and phones already treat it
//    so: binStatus), and whoever looks after the kid is told to hand it over. One made right
//    early (bin_settle, in the database) is told the same way. Once per thing.
// 2. A GOOD DAY pays off the same evening: half an hour before a kid's bedtime (7 PM without
//    one), a day at or under their goal gives its stars, once (slip_good_day). For every kid of
//    a family that is using slips, so the one who never slips isn't the one left out. A slip
//    logged after that takes nothing back.

type Admin = SupabaseClient;
const names = (list: string[]) => (list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);
const stars = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;

export async function settleSlips(admin: Admin, now: Date): Promise<{ back: number; goodDays: number }> {
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  let back = 0;
  let goodDays = 0;

  // ── 1. The bin ──
  await admin.from("bin_items").update({ returned_at: nowIso, returned_how: "time" }).is("returned_at", null).is("deleted_at", null).lte("ends_at", nowIso);
  const { data: returned } = await admin
    .from("bin_items")
    .select("id, household_id, child_id, name, ends_at, returned_at, returned_how")
    .is("deleted_at", null)
    .in("returned_how", ["time", "fixed"])
    .gte("returned_at", new Date(nowMs - 45 * 60_000).toISOString());
  const byKid = new Map<string, { household: string; how: string; things: string[]; at: string }>();
  for (const b of returned ?? []) {
    if (!(await claimOnce(admin, b.household_id, "bin_back", b.id, "once"))) continue;
    const cur = byKid.get(b.child_id) ?? { household: b.household_id as string, how: b.returned_how as string, things: [] as string[], at: b.ends_at as string };
    cur.things.push(b.name);
    byKid.set(b.child_id, cur);
  }
  if (byKid.size) {
    const { data: kids } = await admin.from("children").select("id, name, household_id").in("id", [...byKid.keys()]);
    const { data: hhs } = await admin.from("households").select("id, settings").in("id", [...new Set([...byKid.values()].map((v) => v.household))]);
    const tzOf = new Map((hhs ?? []).map((h) => [h.id, tzFromSettings(h.settings as Record<string, unknown> | null)]));
    for (const [childId, v] of byKid) {
      const kid = (kids ?? []).find((k) => k.id === childId);
      const name = firstName(kid?.name ?? "your kid");
      const what = names(v.things);
      await notify({
        householdId: v.household,
        category: "slips",
        childId,
        title: `${what}: out of the bin for ${name}`,
        body: v.how === "fixed" ? `${name} made everything right, so ${v.things.length === 1 ? "it comes" : "they come"} back early. Hand ${v.things.length === 1 ? "it" : "them"} over, with a kind word.` : `Its time was ${formatTimeInTz(Date.parse(v.at), tzOf.get(v.household) ?? "America/New_York")}. Hand ${v.things.length === 1 ? "it" : "them"} back.`,
        route: `/app/children/${childId}?tab=slips`,
      });
      back += v.things.length;
    }
  }

  // ── 2. A good day ──
  const since = new Date(nowMs - (SLIP_WINDOW_DAYS + 1) * 86_400_000).toISOString();
  const { data: rows } = await admin.from("slips").select("id, household_id, child_id, label, emoji, fix, happened_at, fixed_at, deleted_at").is("deleted_at", null).gte("happened_at", since).limit(20_000);
  const byHouse = new Map<string, Slip[]>();
  for (const r of (rows ?? []) as (Slip & { household_id: string })[]) {
    if (nowMs - Date.parse(r.happened_at) >= SLIP_WINDOW_DAYS * 86_400_000) continue;
    if (!byHouse.has(r.household_id)) byHouse.set(r.household_id, []);
    byHouse.get(r.household_id)!.push(r);
  }
  if (byHouse.size) {
    const ids = [...byHouse.keys()];
    const [{ data: hhs }, { data: kids }] = await Promise.all([
      admin.from("households").select("id, settings").in("id", ids),
      admin.from("children").select("id, household_id, name, birthday, settings").in("household_id", ids).is("deleted_at", null),
    ]);
    for (const hh of hhs ?? []) {
      const tz = tzFromSettings(hh.settings as Record<string, unknown> | null);
      const nowMin = minutesIntoDayInTz(now, tz);
      const todayKey = dayKeyInTz(now, tz);
      const slips = byHouse.get(hh.id) ?? [];
      const won: { id: string; name: string; stars: number; count: number }[] = [];
      for (const kid of (kids ?? []).filter((k) => k.household_id === hh.id)) {
        if (!slipsAllowed(kid.birthday, nowMs)) continue;
        const set = readSlipSettings(kid.settings);
        const tally = tallyDay(slips, kid.id, todayKey, tz, set.goal);
        const day = goodDayOf(tally, kid.settings, nowMin, true);
        if (!day.landed || day.stars <= 0) continue;
        const { data: first, error } = await admin.rpc("slip_good_day", { p_child: kid.id, p_day: todayKey, p_stars: day.stars });
        if (error || first !== true) continue;
        won.push({ id: kid.id, name: firstName(kid.name), stars: day.stars, count: tally.count });
      }
      if (!won.length) continue;
      goodDays += won.length;
      const one = won.length === 1 ? won[0] : null;
      await notify({
        householdId: hh.id,
        category: "slips",
        ...(one ? { childId: one.id } : {}),
        title: one ? `A good day for ${one.name}` : `A good day for ${names(won.map((w) => w.name))}`,
        body: one
          ? `${one.count === 0 ? "No slips today" : one.count === 1 ? "1 slip today" : `${one.count} slips today`}: ${stars(one.stars)}. Worth saying out loud.`
          : `${won.map((w) => `${w.name} +${w.stars}`).join(", ")}. Worth saying out loud.`,
        route: one ? `/app/children/${one.id}?tab=slips` : "/app",
      });
    }
  }
  return { back, goodDays };
}
