import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notify } from "./dispatch";
import { claimOnce } from "./cron";
import { firstName } from "@/lib/members";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz, tzFromSettings } from "@/lib/tz";
import { SLIP_WINDOW_DAYS, goodDayMinute, slipsAllowed } from "@/lib/slips";
import { readScore } from "@/lib/grade";
import { buildTodayModel } from "@/lib/today";

// What the pulse does for slips and the bin, every 15 minutes (rules: lib/slips.ts).
//
// 1. THE BIN. A thing whose time has come is marked back (the walls and phones already treat it
//    so: binStatus), and whoever looks after the kid is told to hand it over. One made right
//    early (bin_settle, in the database) is told the same way. Once per thing.
//    A make-up job the family's plan gave is put away once its day is over.
// 2. THE DAY'S SCORE (lib/grade.ts) is settled the same evening: half an hour before a kid's
//    bedtime (7 PM without one). A small slip still left undone costs what the family's plan
//    says (slips_left_undone), a day at or over the kid's own line gives its stars
//    (slip_good_day), and the day is kept (day_grades). For every kid of a family whose days
//    are scored, so the one who never slips isn't the one left out. What happens after that
//    takes nothing back; the day is kept once more as it ends (`final`).

type Admin = SupabaseClient;
/** From 11:30 PM the day is kept as it ends. */
const DAY_ENDS = 23 * 60 + 30;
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

  // ── A make-up job is for its own day. Done or not, yesterday's are put away, so they don't
  //    pile up on the family's list of chores. ──
  const before = new Date(nowMs - 30 * 3_600_000).toISOString().slice(0, 10);
  const { data: oldJobs } = await admin.from("consequences").select("ref_id").eq("kind", "job").lt("day", before).gte("created_at", new Date(nowMs - 10 * 86_400_000).toISOString()).not("ref_id", "is", null).limit(500);
  const jobIds = [...new Set((oldJobs ?? []).map((r) => r.ref_id as string))];
  if (jobIds.length) await admin.from("chores").update({ deleted_at: nowIso }).in("id", jobIds).is("deleted_at", null);

  // ── 2. The day's score ──
  const since = new Date(nowMs - SLIP_WINDOW_DAYS * 86_400_000).toISOString();
  const [{ data: slipHomes }, { data: scoreHomes }] = await Promise.all([
    admin.from("slips").select("household_id").is("deleted_at", null).gte("happened_at", since).limit(20_000),
    admin.from("households").select("id").eq("settings->score->>on", "true"),
  ]);
  const ids = [...new Set([...(slipHomes ?? []).map((r) => r.household_id as string), ...(scoreHomes ?? []).map((r) => r.id as string)])];
  if (ids.length) {
    const [{ data: hhs }, { data: kids }] = await Promise.all([
      admin.from("households").select("*").in("id", ids),
      admin.from("children").select("id, household_id, name, birthday, settings").in("household_id", ids).is("deleted_at", null),
    ]);
    for (const hh of hhs ?? []) {
      // (A grown-up switched it off: nothing is scored, whatever the slips say.)
      if (readScore(hh.settings).on === false) continue;
      const tz = tzFromSettings(hh.settings as Record<string, unknown> | null);
      const nowMin = minutesIntoDayInTz(now, tz);
      const todayKey = dayKeyInTz(now, tz);
      const mine = (kids ?? []).filter((k) => k.household_id === hh.id && slipsAllowed(k.birthday, nowMs));
      const { data: kept } = await admin.from("day_grades").select("child_id, final").eq("household_id", hh.id).eq("day", todayKey);
      const have = new Map((kept ?? []).map((r) => [r.child_id as string, r.final === true]));
      const dayEnding = nowMin >= DAY_ENDS;
      const due = mine.filter((k) => (nowMin >= goodDayMinute(k.settings) && !have.has(k.id)) || (dayEnding && have.get(k.id) !== true));
      if (!due.length) continue;
      // The same counts the phone's Today shows (lib/today.ts), so nobody sees two numbers.
      let model: Awaited<ReturnType<typeof buildTodayModel>>;
      try {
        model = await buildTodayModel(admin as never, hh as never);
      } catch (e) {
        console.error("day score:", e instanceof Error ? e.message : e);
        continue;
      }
      const won: { id: string; name: string; stars: number; pct: number; great: boolean }[] = [];
      for (const kid of due) {
        const s = model.kids.find((k) => k.id === kid.id)?.score;
        if (!s || s.pct == null) continue;
        const first = !have.has(kid.id);
        let given = 0;
        if (first) {
          // The evening check, once: a small slip still left undone costs what the plan says,
          // then the day's stars.
          await admin.rpc("slips_left_undone", { p_child: kid.id, p_day: todayKey });
          if (s.stars > 0) {
            const { data: firstTime } = await admin.rpc("slip_good_day", { p_child: kid.id, p_day: todayKey, p_stars: s.stars });
            if (firstTime === true) given = s.stars;
          }
        }
        const g = s.grade;
        const { error } = await admin.from("day_grades").upsert(
          { child_id: kid.id, day: todayKey, household_id: hh.id, pct: s.pct, doing: g.doing, behavior: g.behavior, done: g.done, due: g.due, clean: g.clean, parts: g.parts, slips: g.slips, fixed: g.fixed, line: s.line, level: s.level, final: dayEnding, ...(first ? { stars: given } : {}) },
          { onConflict: "child_id,day" },
        );
        if (error) console.error("day score:", error.message);
        if (first && (s.level === "good" || s.level === "great")) won.push({ id: kid.id, name: firstName(kid.name), stars: given, pct: s.pct, great: s.level === "great" });
      }
      if (!won.length) continue;
      goodDays += won.length;
      const one = won.length === 1 ? won[0] : null;
      await notify({
        householdId: hh.id,
        category: "slips",
        ...(one ? { childId: one.id } : {}),
        title: one ? `${one.great ? "A great day" : "A good day"} for ${one.name}` : `A good day for ${names(won.map((w) => w.name))}`,
        body: one
          ? `${one.pct}% today${one.stars > 0 ? `: ${stars(one.stars)}` : ""}. Worth saying out loud.`
          : `${won.map((w) => `${w.name} ${w.pct}%${w.stars > 0 ? ` +${w.stars}` : ""}`).join(", ")}. Worth saying out loud.`,
        route: one ? `/app/children/${one.id}?tab=slips` : "/app/behavior",
      });
    }
  }
  return { back, goodDays };
}
