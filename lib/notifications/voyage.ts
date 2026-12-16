import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notify } from "./dispatch";
import { claimOnce } from "./cron";
import { firstName } from "@/lib/members";
import { dayKeyInTz, tzFromSettings } from "@/lib/tz";
import { MILES, RANKS, mondayOf, readVoyage, standing, stepWorth, toNextWords, weekStars } from "@/lib/voyage";

// What the pulse does for the voyage, every 15 minutes (rules: lib/voyage.ts).
//
// 1. A NEW RANK is told to the grown-ups, once: their word about it is worth more than the
//    wall's. A kid's ranks so far are noted the first time the pulse sees them (nobody is told
//    about a rank a kid already had when ranks arrived).
// 2. A FULL WEEK: when a kid's good days this week (the days Harbor has kept, Monday to Sunday)
//    reach the family's goal, the week's stars are given (voyage_week_bonus: once per kid and
//    week, and worth 10 miles) and the grown-ups are told.
//
// It runs after the evening's score is settled, so tonight's good day counts tonight.

type Admin = SupabaseClient;
const names = (list: string[]) => (list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);

export async function settleVoyage(admin: Admin, now: Date): Promise<{ ranks: number; weeks: number }> {
  let ranks = 0;
  let weeks = 0;
  const { data: households } = await admin.from("households").select("id, settings");
  for (const hh of households ?? []) {
    try {
      const v = readVoyage(hh.settings);
      if (!v.on) continue;
      const { data: kids } = await admin.from("children").select("id, name").eq("household_id", hh.id).is("deleted_at", null);
      if (!kids?.length) continue;
      const { data: sailed } = await admin.rpc("rpc_kids_voyage", { p_household: hh.id });
      const milesOf = new Map(((sailed ?? []) as { child_id: string; miles: number }[]).map((r) => [r.child_id, r.miles ?? 0]));

      // ── 1. New ranks ──
      const { data: seen } = await admin.from("notification_dispatch_log").select("entity_id, dose_key").eq("household_id", hh.id).eq("kind", "rank");
      const top = new Map<string, number>();
      for (const r of seen ?? []) {
        const n = Number(String(r.dose_key).replace("rank:", ""));
        if (Number.isFinite(n)) top.set(r.entity_id as string, Math.max(top.get(r.entity_id as string) ?? -1, n));
      }
      for (const kid of kids) {
        const s = standing(milesOf.get(kid.id) ?? 0);
        const was = top.get(kid.id);
        if (was != null && s.index <= was) continue;
        if (!(await claimOnce(admin, hh.id, "rank", kid.id, `rank:${s.index}`))) continue;
        // (The first look only notes where they are.)
        if (was == null) continue;
        ranks++;
        const name = firstName(kid.name);
        const brings = v.perks[s.rank.key];
        await notify({
          householdId: hh.id,
          category: "moments",
          childId: kid.id,
          tagKey: `rank:${kid.id}`,
          title: `${name} made ${s.rank.name}`,
          body: `${s.miles.toLocaleString("en-US")} sea miles, one step at a time.${brings ? ` ${s.rank.name} brings: ${brings}.` : ""} ${s.next ? `Next: ${toNextWords(s)}. ` : ""}Worth telling them you saw it.`,
          route: `/app/children/${kid.id}`,
        });
      }

      // ── 2. A full week ──
      if (!v.week.on) continue;
      const tz = tzFromSettings(hh.settings as Record<string, unknown> | null);
      const todayKey = dayKeyInTz(now, tz);
      const monday = mondayOf(todayKey);
      const { data: kept } = await admin.from("day_grades").select("child_id, day, pct, line").eq("household_id", hh.id).gte("day", monday).lte("day", todayKey);
      if (!kept?.length) continue;
      const good = new Map<string, number>();
      for (const d of kept) if ((d.pct as number) >= (d.line as number)) good.set(d.child_id as string, (good.get(d.child_id as string) ?? 0) + 1);
      const made = kids.filter((k) => (good.get(k.id) ?? 0) >= v.week.days);
      if (!made.length) continue;
      // What a full week brings: the family's number, else five finished steps' worth here.
      const { data: routines } = await admin.from("routines").select("routine_steps(reward_points, deleted_at)").eq("household_id", hh.id).is("deleted_at", null);
      const points = (routines ?? []).flatMap((r) => ((r.routine_steps ?? []) as { reward_points: number | null; deleted_at: string | null }[]).filter((s) => !s.deleted_at).map((s) => s.reward_points ?? 0));
      const stars = weekStars(v.week, stepWorth(points));
      const won: { id: string; name: string }[] = [];
      for (const kid of made) {
        const { data: first } = await admin.rpc("voyage_week_bonus", { p_child: kid.id, p_monday: monday, p_stars: stars });
        if (first === true) won.push({ id: kid.id, name: firstName(kid.name) });
      }
      if (!won.length) continue;
      weeks += won.length;
      const one = won.length === 1 ? won[0] : null;
      await notify({
        householdId: hh.id,
        category: "moments",
        ...(one ? { childId: one.id } : {}),
        tagKey: `week:${monday}`,
        title: `A full week for ${names(won.map((w) => w.name))}`,
        body: `${v.week.days} good days since Monday${stars > 0 ? `: ${stars} ${stars === 1 ? "star" : "stars"}${won.length > 1 ? " each" : ""} and ${MILES.week} miles` : ""}. That's the week's goal. Worth saying out loud.`,
        route: one ? `/app/children/${one.id}` : "/app",
      });
    } catch (e) {
      console.error("voyage:", e instanceof Error ? e.message : e);
    }
  }
  return { ranks, weeks };
}

/** (For the checks.) The ranks, in order, so a renamed one can't leave a notification behind. */
export const RANK_NAMES = RANKS.map((r) => r.name);
