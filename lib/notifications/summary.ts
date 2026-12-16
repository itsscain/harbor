import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { claimOnce } from "./cron";
import { sendPush, topicOf } from "./webpush";
import { SUMMARY_KINDS, applyDetail, mergePrefs, withinQuietHours } from "./prefs";
import { dayKeyInTz, minutesIntoDayInTz, tzFromSettings, wallTimeToUtcMs } from "@/lib/tz";

// The evening summary (prefs.summary). For a grown-up who chose it, the good-news kinds
// (SUMMARY_KINDS: a new rank, a full week, a lesson done) land in the app as they happen and the
// phone is told about them ONCE, at the time they picked: one push that names what happened,
// in place of one buzz for each. Nothing that needs someone ever waits for it.
//
// Run by the pulse every 15 minutes; a grown-up is told once a day (the first pulse at or after
// their time, up to two hours late if the pulse was down), and not at all on a day with nothing
// to tell.

type Admin = SupabaseClient;
const WINDOW_MIN = 120;
const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return (h % 24) * 60 + (m || 0);
};

export async function sendEveningSummaries(admin: Admin, now: Date): Promise<number> {
  const { data: rows } = await admin.from("notification_preferences").select("parent_id, prefs").eq("prefs->summary->>enabled", "true");
  if (!rows?.length) return 0;
  let sent = 0;
  for (const row of rows) {
    try {
      const prefs = mergePrefs(row.prefs);
      if (!prefs.summary.enabled) continue;
      const parentId = row.parent_id as string;
      // Their family (the one they own, else one they're a member of) gives the time zone.
      const { data: owned } = await admin.from("households").select("id, settings").eq("owner_id", parentId).limit(1);
      let hh = owned?.[0] ?? null;
      if (!hh) {
        const { data: member } = await admin.from("household_members").select("household_id").eq("profile_id", parentId).limit(1);
        const id = member?.[0]?.household_id;
        if (id) hh = (await admin.from("households").select("id, settings").eq("id", id).maybeSingle()).data ?? null;
      }
      if (!hh) continue;
      const tz = tzFromSettings(hh.settings as Record<string, unknown> | null);
      const nowMin = minutesIntoDayInTz(now, tz);
      const at = toMin(prefs.summary.at);
      if (nowMin < at || nowMin >= at + WINDOW_MIN) continue;
      const todayKey = dayKeyInTz(now, tz);
      if (!(await claimOnce(admin, hh.id, "summary", parentId, todayKey))) continue;
      if (withinQuietHours(prefs.quietHours, tz)) continue;

      const since = new Date(wallTimeToUtcMs(`${todayKey}T00:00`, tz)).toISOString();
      const kinds = SUMMARY_KINDS.filter((c) => prefs.categories[c] !== false);
      if (!kinds.length) continue;
      const { data: news } = await admin.from("notifications").select("title").eq("parent_id", parentId).eq("status", "unread").in("category", kinds).gte("created_at", since).order("created_at", { ascending: true }).limit(20);
      if (!news?.length) continue;
      const titles = news.map((n) => n.title as string);
      const body = `${titles.slice(0, 3).join(" · ")}${titles.length > 3 ? `, and ${titles.length - 3} more` : ""}`;
      const shown = applyDetail(prefs.detailLevel, "Today at home", body);
      const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("parent_id", parentId).eq("active", true);
      let reached = false;
      for (const s of subs ?? []) {
        const res = await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, { title: shown.title, body: shown.body, route: "/app/notifications", tier: 4, tag: "summary" }, { ttl: 6 * 60 * 60, urgency: "low", topic: topicOf(`${parentId}:summary`) });
        if (res.ok) {
          reached = true;
          await admin.from("push_subscriptions").update({ last_success_at: new Date().toISOString() }).eq("id", s.id);
        } else if (res.gone) {
          await admin.from("push_subscriptions").update({ active: false }).eq("id", s.id);
        }
      }
      if (reached) sent++;
    } catch (e) {
      console.error("summary:", e instanceof Error ? e.message : e);
    }
  }
  return sent;
}
