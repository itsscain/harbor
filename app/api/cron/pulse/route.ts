import { createAdminClient } from "@/lib/supabase/admin";
import { tzFromSettings, minutesIntoDayInTz, dayKeyInTz, weekdayInTz, formatTimeInTz } from "@/lib/tz";
import { eventsForDay } from "@/lib/kiosk/calendar";
import type { KioskEvent } from "@/lib/kiosk/types";
import { notify } from "@/lib/notifications/dispatch";
import { claimOnce as claim } from "@/lib/notifications/cron";
import { sendLateRoutineAlerts } from "@/lib/notifications/late";
import { purgeRemovedPhotos } from "@/lib/photos/purge";
import { settleSlips } from "@/lib/notifications/slips";
import { settleVoyage } from "@/lib/notifications/voyage";
import { sendEveningSummaries } from "@/lib/notifications/summary";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// The pulse — the frequent (every ~15 min via Supabase pg_cron) notification engine.
// It fires time-based nudges that a once-daily Vercel-Hobby cron can't: event reminders,
// due reminders, medication doses coming up, and a grown-up's routine that has run past its
// time (lib/notifications/late.ts). Each is deduped via notification_dispatch_log
// so it sends exactly once, and carries a SPECIFIC route so tapping the phone notification
// deep-links to the right screen. Delivery still honors each parent's prefs inside notify().

function authorized(req: Request): boolean {
  const secret = process.env.PULSE_SECRET || process.env.CRON_SECRET;
  if (!secret) return true; // local dev
  const h = req.headers.get("authorization");
  return h === `Bearer ${secret}`;
}

const toMin = (hm: string): number => {
  const [h, m] = String(hm).split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

async function handle(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });

  const admin = createAdminClient();
  const now = new Date();
  const { data: households } = await admin.from("households").select("id, settings");
  let events = 0;
  let reminders = 0;
  let meds = 0;

  for (const hh of households ?? []) {
    const tz = tzFromSettings(hh.settings as Record<string, unknown> | null);
    const nowMin = minutesIntoDayInTz(now, tz);
    const todayKey = dayKeyInTz(now, tz);
    const dow = weekdayInTz(now, tz);

    // 1) EVENT reminders — a timed event starting within the next ~40 min. Deep-links to Calendar.
    const { data: evRows } = await admin
      .from("events")
      .select("id, child_id, title, emoji, location, starts_at, ends_at, all_day, is_countdown, person_label, color, responsible_label, recurrence_rule, rrule, exdates, tzid, recurrence_parent_id, recurrence_date, assignee_ids, is_private")
      .eq("household_id", hh.id)
      .is("deleted_at", null);
    for (const e of eventsForDay((evRows ?? []) as unknown as KioskEvent[], now, tz)) {
      if (e.all_day) continue;
      const until = minutesIntoDayInTz(new Date(e.starts_at), tz) - nowMin;
      if (until < 0 || until >= 40) continue;
      if (!(await claim(admin, hh.id, "event", e.id, todayKey))) continue;
      const at = formatTimeInTz(new Date(e.starts_at), tz);
      await notify({
        householdId: hh.id,
        category: "events",
        title: e.title,
        body: `Coming up at ${at}${e.location ? ` · ${e.location}` : ""}.`,
        route: "/app/calendar",
      });
      events++;
    }

    // 2) REMINDERS due TODAY (not done, not snoozed past today) — one push on the due day, not a
    //    daily nag while overdue (overdue ones surface on the Today screen instead).
    const { data: remRows } = await admin
      .from("reminders")
      .select("id, title, due_date, done, snoozed_until")
      .eq("household_id", hh.id)
      .is("deleted_at", null)
      .eq("done", false)
      .eq("due_date", todayKey);
    for (const r of remRows ?? []) {
      if (r.snoozed_until && r.snoozed_until > todayKey) continue;
      if (!(await claim(admin, hh.id, "reminder", r.id, todayKey))) continue;
      await notify({
        householdId: hh.id,
        category: "events",
        title: "Reminder",
        body: r.title,
        route: "/app/plan",
      });
      reminders++;
    }

    // 3) MEDICATION doses coming up within ~20 min. Deep-links to the Medication station.
    const { data: medRows } = await admin
      .from("medications")
      .select("id, name, dose, schedule_times, days_of_week, active")
      .eq("household_id", hh.id)
      .eq("active", true)
      .is("deleted_at", null);
    for (const m of medRows ?? []) {
      const days = (m.days_of_week as number[] | null) ?? null;
      if (days && days.length && !days.includes(dow)) continue;
      for (const t of (m.schedule_times as string[] | null) ?? []) {
        const until = toMin(t) - nowMin;
        if (until < 0 || until >= 20) continue;
        if (!(await claim(admin, hh.id, "med", m.id, `${todayKey}:${t}`))) continue;
        await notify({
          householdId: hh.id,
          category: "medication",
          title: `Medicine: ${m.name}`,
          body: `${m.dose ? `${m.dose} · ` : ""}due at ${formatTimeInTz(new Date(`${todayKey}T${t.length === 5 ? t : t.slice(0, 5)}:00`), tz) || t}.`,
          route: "/app/medication",
        });
        meds++;
      }
    }
  }

  // 4) A GROWN-UP'S ROUTINE past its time, for whoever looks after them (and "…is done" when it
  //    gets finished). Never allowed to get in the way of the reminders above.
  let late: { late: number; done: number } | undefined;
  try {
    const r = await sendLateRoutineAlerts(admin, now);
    late = { late: r.late, done: r.done };
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
  }

  // 5) A GROUNDING whose set time has passed: the walls and phones already treat it as over
  //    (lib/kiosk/grounding.ts); this marks the row so nothing is left switched "on".
  try {
    await admin.from("groundings").update({ status: "ended" }).eq("status", "active").not("ends_at", "is", null).lte("ends_at", now.toISOString());
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
  }

  // 6) SLIPS AND THE BIN: a thing whose time has come goes back (and a grown-up is told to hand
  //    it over), and a good day pays off the same evening (lib/notifications/slips.ts).
  let slips: { back: number; goodDays: number } | undefined;
  try {
    slips = await settleSlips(admin, now);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
  }

  // The voyage (lib/voyage.ts): a kid's new rank is told once, and a full week gives its stars.
  // After the score, so tonight's good day counts tonight.
  let voyage: { ranks: number; weeks: number } | undefined;
  try {
    voyage = await settleVoyage(admin, now);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
  }

  // Housekeeping on the :00 pulse (hourly): the files of photos removed 30+ days ago and of
  // uploads that never finished. Never allowed to get in the way of the reminders above.
  let photos: { files: number; rows: number } | undefined;
  // The evening summary for anyone who chose one push in place of several (prefs.summary).
  let summaries = 0;
  try {
    summaries = await sendEveningSummaries(admin, now);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
  }
  if (now.getUTCMinutes() < 15) {
    // Old news stops counting as unread (0104): the bell is for what still needs someone.
    try {
      await admin.rpc("notifications_age_out");
    } catch (e) {
      console.error(e instanceof Error ? e.message : e);
    }
    try {
      photos = await purgeRemovedPhotos(admin);
    } catch (e) {
      console.error(e instanceof Error ? e.message : e);
    }
  }

  return Response.json({ ok: true, households: (households ?? []).length, events, reminders, meds, ...(late ? { late: late.late, lateDone: late.done } : {}), ...(slips ? { binBack: slips.back, goodDays: slips.goodDays } : {}), ...(voyage ? { ranks: voyage.ranks, weeks: voyage.weeks } : {}), ...(summaries ? { summaries } : {}), ...(photos ? { photos } : {}) });
}

// Supabase pg_cron calls this via net.http_post (POST); a manual/browser check uses GET.
export const GET = handle;
export const POST = handle;
