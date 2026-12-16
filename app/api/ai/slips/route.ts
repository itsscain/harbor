import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyHousehold } from "@/lib/household";
import { getHouseholdAi } from "@/lib/ai/anthropic";
import { SLIP_PICTURES, planFromSlips, writeUpSlip, type CoachRoutine, type SlipPlan, type SlipWriteUp } from "@/lib/ai/slips";
import { serverEnv } from "@/lib/env";
import { firstName } from "@/lib/members";
import { formatClock } from "@/lib/kiosk/calendar";
import { dayKeyInTz, formatInTz, formatTimeInTz, tzFromSettings } from "@/lib/tz";
import { PART_LABEL, SLIP_LEVELS, SLIP_WINDOW_DAYS, binOf, dayPart, goodDayMinute, readSlipSettings, slipLevel, slipPatterns, slipsAllowed, tallyDay, type BinItem, type Slip } from "@/lib/slips";
import { ageOn, planLines, readPlan } from "@/lib/discipline";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// The slips coach (lib/ai/slips.ts), for a signed-in grown-up of the family. It only READS and
// suggests: nothing is logged or changed here. What it suggests that Harbor can do with one tap
// (a step with a timer, a timer on a step that's already there) comes back with the ids to do it
// with, checked against this kid's own routines; the phone asks before applying any of it.
//
// The key is the family's own or the server's ANTHROPIC_API_KEY, and stays on the server. A
// family gets a few dozen asks a day, so a key can't be run down from one phone.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAILY_MOST = 40;

export type CoachApply = { kind: "new_step"; routineId: string; routine: string; label: string; minutes: number } | { kind: "step_timer"; stepId: string; routine: string; label: string; minutes: number };
export type CoachNext = { title: string; how: string; apply: CoachApply | null };
export type CoachWriteUp = { label: string; fix: string; emoji: string; level: 1 | 2 | 3; kind: SlipWriteUp["kind"]; reading: string; say: string; praise: string; next: CoachNext[] };
export type CoachPlan = { summary: string; patterns: { what: string; detail: string }[]; focus: string[]; next: CoachNext[]; praise: string; talk: string };
export type CoachReply = { ok: true; write: CoachWriteUp } | { ok: true; plan: CoachPlan } | { ok: true; concern: string } | { ok: false; error: string };

const reply = (body: CoachReply, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const clip = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

function ageOf(birthday: string | null, now: number): number | null {
  if (!birthday) return null;
  const b = new Date(`${birthday.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(b.getTime())) return null;
  const d = new Date(now);
  let age = d.getUTCFullYear() - b.getUTCFullYear();
  if (d.getUTCMonth() < b.getUTCMonth() || (d.getUTCMonth() === b.getUTCMonth() && d.getUTCDate() < b.getUTCDate())) age--;
  return age >= 0 && age < 25 ? age : null;
}

export async function POST(req: Request) {
  let body: { kind?: unknown; childId?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply({ ok: false, error: "That didn't come through. Try again." }, 400);
  }
  const kind = body.kind === "plan" ? "plan" : body.kind === "write" ? "write" : null;
  const childId = typeof body.childId === "string" && UUID.test(body.childId) ? body.childId : null;
  const text = clip(body.text, 1200);
  if (!kind || !childId || (kind === "write" && text.length < 8)) return reply({ ok: false, error: kind === "write" ? "Say what happened in a sentence or two first." : "That didn't come through. Try again." }, 400);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return reply({ ok: false, error: "Sign in again to use this." }, 401);
  const household = await getMyHousehold();
  if (!household) return reply({ ok: false, error: "No household found." }, 403);

  const own = await getHouseholdAi(household.id);
  const key = own?.enabled ? own.key : serverEnv.anthropicApiKey;
  if (!key) return reply({ ok: false, error: "The AI helper isn't set up on this server yet." }, 503);

  const now = Date.now();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  const todayKey = dayKeyInTz(now, tz);

  const { data: kid } = await supabase.from("children").select("id, name, birthday, settings").eq("id", childId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
  if (!kid) return reply({ ok: false, error: "That child isn't in your family." }, 404);
  if (!slipsAllowed(kid.birthday, now)) return reply({ ok: false, error: "Slips aren't for kids this young." }, 400);

  // A few dozen asks a day for a family (counted on the server; a missing service key just skips it).
  try {
    const admin = createAdminClient();
    const { count } = await admin.from("notification_dispatch_log").select("id", { count: "exact", head: true }).eq("household_id", household.id).eq("kind", "ai_slips").like("dose_key", `${todayKey}:%`);
    if ((count ?? 0) >= DAILY_MOST) return reply({ ok: false, error: "That's the most the AI helper answers in a day. It's back tomorrow." }, 429);
    await admin.from("notification_dispatch_log").insert({ household_id: household.id, kind: "ai_slips", entity_id: household.id, dose_key: `${todayKey}:${now}:${Math.random().toString(36).slice(2, 8)}` });
  } catch {
    /* no service role here: no cap */
  }

  const since = new Date(now - (SLIP_WINDOW_DAYS + 1) * 86_400_000).toISOString();
  const [{ data: routineRows }, { data: slipRows }, { data: binRows }] = await Promise.all([
    supabase.from("routines").select("id, name, child_id, scope, assigned_child_ids, active, start_time, end_time, sort_order, routine_steps(id, label, duration_min, deleted_at, order_index)").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("slips").select("id, child_id, rule_id, label, emoji, fix, level, note, happened_at, fixed_at, deleted_at").eq("child_id", kid.id).is("deleted_at", null).gte("happened_at", since).order("happened_at", { ascending: false }),
    supabase.from("bin_items").select("id, child_id, name, emoji, reason, ends_at, early_on_fix, started_at, returned_at, returned_how, deleted_at").eq("child_id", kid.id).is("deleted_at", null).is("returned_at", null),
  ]);

  type Row = { id: string; name: string; child_id: string | null; scope: string | null; assigned_child_ids: string[] | null; active: boolean | null; start_time: string | null; end_time: string | null; sort_order: number | null; routine_steps: { id: string; label: string; duration_min: number | null; deleted_at: string | null; order_index: number }[] | null };
  const mine = ((routineRows ?? []) as unknown as Row[])
    .filter((r) => r.active !== false && (r.child_id === kid.id || (r.scope === "shared" && (r.assigned_child_ids ?? []).includes(kid.id))))
    .sort((a, b) => (a.start_time ?? "99").localeCompare(b.start_time ?? "99") || (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((r) => ({ id: r.id, name: r.name, when: r.start_time && r.end_time ? `${formatClock(r.start_time.slice(0, 5))} to ${formatClock(r.end_time.slice(0, 5))}` : null, steps: (r.routine_steps ?? []).filter((s) => !s.deleted_at).sort((a, b) => a.order_index - b.order_index) }));
  const routines: CoachRoutine[] = mine.map((r) => ({ name: r.name, when: r.when, steps: r.steps.map((s) => ({ label: s.label, minutes: s.duration_min })) }));

  const slips = (slipRows ?? []) as (Slip & { note: string | null })[];
  const set = readSlipSettings(kid.settings);
  const plan = readPlan(household.settings);
  const kidInfo = {
    age: ageOf(kid.birthday, now),
    todayCount: tallyDay(slips, kid.id, todayKey, tz).count,
    plan: planLines(plan, { age: ageOn(kid.birthday, now), hasThings: set.things.length > 0, checkAt: goodDayMinute(kid.settings) }, "grownup"),
  };
  const name = firstName(kid.name);
  const named = (s: string, max: number) => clip(s, max).replaceAll("{name}", name);
  // Words for the kid's own screen never carry their name.
  const bare = (s: string, max: number) => clip(clip(s, 200).replaceAll("{name}", "").replace(/\s{2,}/g, " "), max);

  const norm = (s: string) => s.trim().toLowerCase();
  const resolve = (list: (SlipWriteUp | SlipPlan)["next"]): CoachNext[] =>
    list.slice(0, 3).flatMap((n): CoachNext[] => {
      const title = named(n.title, 80);
      const how = named(n.how, 320);
      if (!title || !how) return [];
      const minutes = Math.max(0, Math.min(45, Math.round(Number(n.apply?.minutes) || 0)));
      const routine = mine.find((r) => norm(r.name) === norm(n.apply?.routine ?? ""));
      let apply: CoachApply | null = null;
      if (routine && n.apply.kind === "new_step") {
        const label = bare(n.apply.step, 60);
        // (Not a second copy of a step that's already there.)
        if (label && !routine.steps.some((s) => norm(s.label) === norm(label))) apply = { kind: "new_step", routineId: routine.id, routine: routine.name, label, minutes };
      } else if (routine && n.apply.kind === "step_timer" && minutes > 0) {
        const step = routine.steps.find((s) => norm(s.label) === norm(n.apply.step));
        if (step && step.duration_min !== minutes) apply = { kind: "step_timer", stepId: step.id, routine: routine.name, label: step.label, minutes };
      }
      return [{ title, how, apply }];
    });

  if (kind === "write") {
    const r = await writeUpSlip(key, { kid: kidInfo, routines, text });
    if (!r.ok) return reply(r, 502);
    const w = r.data;
    if (!w.safe) return reply({ ok: true, concern: named(w.concern, 600) || "This sounds like more than a slips list is for. Their pediatrician or a licensed therapist is the right call; in an emergency, call your local emergency number." });
    const label = bare(w.label, 48).replace(/[.]+$/, "");
    if (!label) return reply({ ok: false, error: "Claude didn't come back with a slip for that. Try saying what happened more simply." }, 502);
    return reply({
      ok: true,
      write: { label, fix: bare(w.fix, 70) || "Talk it over with a grown-up.", emoji: SLIP_PICTURES[w.picture] ?? SLIP_PICTURES.other, level: w.level === "serious" ? 3 : w.level === "rule" ? 2 : 1, kind: w.kind, reading: named(w.reading, 360), say: named(w.say, 260), praise: named(w.praise, 320), next: resolve(w.next).slice(0, 2) },
    });
  }

  const p = slipPatterns(slips, kid.id, now, tz);
  const { data: keptDays } = await supabase.from("day_grades").select("pct, line").eq("child_id", kid.id).lt("day", todayKey).order("day", { ascending: false }).limit(14);
  if (p.total < 3) return reply({ ok: false, error: "There isn't enough here yet: this needs a few slips over a few days to say anything worth hearing." }, 400);
  const bin = binOf((binRows ?? []) as BinItem[], kid.id, { slips, now });
  const r = await planFromSlips(key, {
    kid: kidInfo,
    routines,
    days: p.days.length,
    goodDays: (keptDays ?? []).filter((d) => d.pct >= d.line).length,
    countedDays: (keptDays ?? []).length,
    bin: bin.map((b) => b.item.name),
    slips: slips.map((s) => {
      const at = Date.parse(s.happened_at);
      return { label: s.label, level: SLIP_LEVELS[slipLevel(s) - 1].name.toLowerCase(), when: `${formatInTz(at, tz, { weekday: "short", month: "short", day: "numeric" })} ${formatTimeInTz(at, tz)}`, part: PART_LABEL[dayPart(at, tz)].toLowerCase(), fixed: !!s.fixed_at, note: s.note };
    }),
  });
  if (!r.ok) return reply(r, 502);
  const d = r.data;
  if (!d.safe) return reply({ ok: true, concern: named(d.concern, 600) || "This sounds like more than a slips list is for. Their pediatrician or a licensed therapist is the right call; in an emergency, call your local emergency number." });
  const labels = new Set(p.top.map((t) => norm(t.label)));
  return reply({
    ok: true,
    plan: {
      summary: named(d.summary, 520),
      patterns: d.patterns.slice(0, 3).map((x) => ({ what: named(x.what, 60), detail: named(x.detail, 240) })).filter((x) => x.what && x.detail),
      focus: d.focus.filter((f) => labels.has(norm(f))).slice(0, 3),
      next: resolve(d.next).slice(0, 3),
      praise: named(d.praise, 320),
      talk: named(d.talk, 420),
    },
  });
}
