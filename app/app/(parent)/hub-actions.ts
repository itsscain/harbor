"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { getHouseholdAi, haikuJson, haikuText, aiErrorMessage } from "@/lib/ai/anthropic";
import { planDinners } from "@/lib/ai/mealPlan";
import { buildCornerPlan, buildCornerReport, sanitizeCornerPlan, type CornerPlan } from "@/lib/ai/corner";
import { extractFromCapture, isCaptureImageType, type CaptureResult } from "@/lib/ai/capture";
import { buildTidesInsight, type TidesInsight } from "@/lib/ai/tides";
import { createAdminClient } from "@/lib/supabase/admin";
import { env, serverEnv } from "@/lib/env";
import { tzFromSettings, wallTimeToUtcMs, dayKeyInTz } from "@/lib/tz";
import { formatClock } from "@/lib/kiosk/calendar";
import type { Json } from "@/lib/database.types";
import { groundingInForce, untilWords } from "@/lib/kiosk/grounding";

/** Drop cached AI briefs for a household so the screensaver brief regenerates
 *  fresh — call after changing data the brief talks about (e.g. events), so a
 *  deleted event can't linger in today's summary. Best-effort (keyless-safe). */
async function invalidateBriefs(household_id: string) {
  try {
    await createAdminClient().from("ai_briefs").delete().eq("household_id", household_id);
  } catch {
    /* no service key / offline — the brief still refreshes next day */
  }
}

function str(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
}
function int(v: FormDataEntryValue | null, fb = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fb;
}
function nowIso() {
  return new Date().toISOString();
}

async function myHouseholdId(): Promise<string> {
  const h = await getMyHousehold();
  if (!h) throw new Error("No household found.");
  return h.id;
}

// ── Grounding / Reset days ───────────────────────────────────────────────────
/** Parse a JSON string[] from a form field into a clean, capped list (or null). */
function strList(v: FormDataEntryValue | null): string[] | null {
  if (typeof v !== "string" || !v) return null;
  try {
    const parsed: unknown = JSON.parse(v);
    if (!Array.isArray(parsed)) return null;
    const out = parsed
      .filter((x): x is string => typeof x === "string")
      .map((x) => x.trim().slice(0, 30))
      .filter(Boolean)
      .slice(0, 12);
    return out.length ? out : null;
  } catch {
    return null;
  }
}

/** Add days to a YYYY-MM-DD date string (UTC math → no timezone drift). */
function addDaysStr(startStr: string, n: number): string {
  const [y, m, d] = startStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export async function startGrounding(childId: string, formData: FormData) {
  await requireUser();
  const household_id = await myHouseholdId();
  const supabase = await createClient();
  const days = Math.min(60, Math.max(1, int(formData.get("days"), 3)));
  const started_on = str(formData.get("started_on")) ?? new Date().toISOString().slice(0, 10);
  const ends_on = addDaysStr(started_on, days - 1);
  // One active grounding per child — close any existing first.
  await supabase.from("groundings").update({ status: "ended" }).eq("child_id", childId).eq("status", "active");
  const { error } = await supabase.from("groundings").insert({
    household_id,
    child_id: childId,
    reason: str(formData.get("reason")),
    note: str(formData.get("note")),
    started_on,
    ends_on,
    pause_rewards: formData.get("pause_rewards") === "on",
    pause_screen_time: formData.get("pause_screen_time") === "on",
    privileges_lost: strList(formData.get("privileges")),
    status: "active",
  });
  // 23505 = the one-active-per-child unique index fired on a concurrent double-fire;
  // an active grounding already exists, so treat it as a successful no-op.
  if (error && error.code !== "23505") throw new Error(error.message);
  revalidatePath(`/app/children/${childId}`);
}

// ── The grounding switch ─────────────────────────────────────────────────────
type SwitchResult = { ok: true; message: string } | { ok: false; error: string };

/** Ground a kid until a grown-up flips it back off (no end date). While grounded the wall pauses
 *  their fun steps, the reward store and screen time — stars can still be earned, because doing
 *  the right thing still counts — turns their screen amber and coaches them toward lifting it. */
export async function setGrounded(childId: string, on: boolean): Promise<SwitchResult> {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) return { ok: false, error: "No household found." };
  const supabase = await createClient();
  const { data: kid } = await supabase
    .from("children")
    .select("name, settings")
    .eq("id", childId)
    .eq("household_id", household.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  // One active grounding per child: flipping either way first closes whatever is on now.
  const { error: endError } = await supabase.from("groundings").update({ status: "ended" }).eq("child_id", childId).eq("status", "active");
  if (endError) return { ok: false, error: "Couldn't change that. Try again." };
  if (on) {
    const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
    const { error } = await supabase.from("groundings").insert({
      household_id: household.id,
      child_id: childId,
      started_on: dayKeyInTz(new Date(), tz),
      ends_on: null,
      pause_rewards: true,
      pause_screen_time: true,
      pause_fun: true,
      status: "active",
    });
    // 23505 = a quick double-tap already grounded them — same outcome.
    if (error && error.code !== "23505") return { ok: false, error: "Couldn't ground them. Try again." };
  }
  revalidatePath("/app");
  revalidatePath(`/app/children/${childId}`);
  // Say what else just changed: a grounded kid with a "bedtime when grounded" goes to bed sooner.
  const s = (kid.settings ?? {}) as Record<string, unknown>;
  const early = typeof s.bedtime === "string" && typeof s.groundedBedtime === "string" && s.groundedBedtime < s.bedtime ? formatClock(s.groundedBedtime) : null;
  return { ok: true, message: on ? `${kid.name} is grounded${early ? ` · bedtime when grounded is ${early}` : ""}` : `${kid.name} is ungrounded` };
}

/** The Ground switch's sheet: ground this kid — or change a grounding that's already on — until
 *  a set time, or until a grown-up switches it off. `date` + `time` are the family's own clock.
 *  The wall shows the kid when it ends and how long that is; the minute it passes they're no
 *  longer grounded (lib/kiosk/grounding.ts), and the pulse marks the row ended. */
export async function groundUntil(childId: string, formData: FormData): Promise<SwitchResult> {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) return { ok: false, error: "No household found." };
  const supabase = await createClient();
  const { data: kid } = await supabase.from("children").select("name, settings").eq("id", childId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  const now = Date.now();

  let endsAt: string | null = null;
  if (formData.get("mode") === "time") {
    const date = String(formData.get("date") ?? "");
    const time = String(formData.get("time") ?? "").slice(0, 5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { ok: false, error: "Pick a day and a time." };
    const at = wallTimeToUtcMs(`${date}T${time}`, tz);
    if (!Number.isFinite(at) || at < now + 60_000) return { ok: false, error: "Pick a time that's still ahead." };
    if (at > now + 60 * 86_400_000) return { ok: false, error: "That's more than two months away. Pick something sooner." };
    endsAt = new Date(at).toISOString();
  }

  const { data: on } = await supabase.from("groundings").select("id, ends_on, ends_at").eq("child_id", childId).eq("status", "active").is("deleted_at", null).maybeSingle();
  if (on && groundingInForce(on, now, dayKeyInTz(now, tz))) {
    // Already grounded: only when it ends changes (a count of days gives way to the time picked).
    const { error } = await supabase.from("groundings").update({ ends_at: endsAt, ends_on: null }).eq("id", on.id);
    if (error) return { ok: false, error: "Couldn't change that. Try again." };
  } else {
    if (on) await supabase.from("groundings").update({ status: "ended" }).eq("id", on.id); // one that had run out
    const { error } = await supabase.from("groundings").insert({
      household_id: household.id,
      child_id: childId,
      started_on: dayKeyInTz(now, tz),
      ends_on: null,
      ends_at: endsAt,
      pause_rewards: true,
      pause_screen_time: true,
      pause_fun: true,
      status: "active",
    });
    if (error && error.code !== "23505") return { ok: false, error: "Couldn't ground them. Try again." };
  }
  revalidatePath("/app");
  revalidatePath(`/app/children/${childId}`);
  // Say what else just changed: a grounded kid with a "bedtime when grounded" goes to bed sooner.
  const s = (kid.settings ?? {}) as Record<string, unknown>;
  const early = typeof s.bedtime === "string" && typeof s.groundedBedtime === "string" && s.groundedBedtime < s.bedtime ? ` · bedtime when grounded is ${formatClock(s.groundedBedtime)}` : "";
  return { ok: true, message: `${kid.name} is grounded until ${endsAt ? untilWords(Date.parse(endsAt), now, tz) : "you switch it off"}${early}` };
}

/** Shorten ("earn a day back", delta -1) or extend (+1). Ends it if it would go past the start. */
export async function adjustGrounding(id: string, childId: string, delta: number) {
  await requireUser();
  const supabase = await createClient();
  const { data: g } = await supabase
    .from("groundings")
    .select("started_on, ends_on")
    .eq("id", id)
    .maybeSingle();
  if (!g) return;
  if (!g.ends_on) return; // grounded by the switch (no end date): nothing to shorten — flip it off instead
  const newEnd = addDaysStr(g.ends_on, delta);
  if (newEnd < g.started_on) {
    await supabase.from("groundings").update({ status: "ended" }).eq("id", id);
  } else {
    await supabase.from("groundings").update({ ends_on: newEnd }).eq("id", id);
  }
  revalidatePath(`/app/children/${childId}`);
}

export async function endGrounding(id: string, childId: string) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("groundings").update({ status: "ended" }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/app/children/${childId}`);
}

// ── Calm Corner (supportive timeout) ─────────────────────────────────────────
function ageFromBirthday(birthday: string | null | undefined): number | null {
  if (!birthday) return null;
  const b = new Date(`${birthday}T00:00:00`);
  const now = new Date();
  return (
    now.getFullYear() -
    b.getFullYear() -
    (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate()) ? 1 : 0)
  );
}

/** A calm, supportive default when there's no AI key (still kind, never shaming). */
const DEFAULT_CORNER_PLAN: CornerPlan = {
  steps: [
    "Take 5 slow belly breaths — in through your nose, out through your mouth.",
    "Let your body get calm and still.",
    "Think of one kinder thing you could try next time.",
  ],
  reminder: "When we have big feelings, we can take a break instead of yelling or hurting.",
  encouragement: "Everyone has hard moments. I know you can reset — and I love you.",
};

/** Start a calm-corner reset: asks-a-reason flow, age-based timer, an AI plan +
 *  encouragement shown (and read aloud) on the wall. Never shaming. */
export async function startCorner(childId: string, formData: FormData) {
  await requireUser();
  const household_id = await myHouseholdId();
  const supabase = await createClient();

  const { data: child } = await supabase
    .from("children")
    .select("name, birthday, ai_profile")
    .eq("id", childId)
    .maybeSingle();
  if (!child) throw new Error("Child not found.");

  const age = ageFromBirthday(child.birthday);
  const reason = str(formData.get("reason"));
  const feeling = str(formData.get("feeling"));
  // Duration: a parent override wins, else ~1 minute per year of age, clamped 2–12.
  const override = int(formData.get("minutes"), 0);
  const minutes = override > 0 ? Math.min(30, override) : Math.min(12, Math.max(2, age ?? 5));

  // Generate a gentle plan (best-effort; falls back to a kind default).
  let plan: CornerPlan = DEFAULT_CORNER_PLAN;
  const ai = await getHouseholdAi(household_id);
  if (ai?.enabled) {
    try {
      const profile = (child.ai_profile ?? null) as { interests?: string[] } | null;
      const recent = await supabase
        .from("corners")
        .select("id")
        .eq("child_id", childId)
        .gte("started_at", new Date(Date.now() - 30 * 86_400_000).toISOString());
      const cleaned = sanitizeCornerPlan(
        await buildCornerPlan({
          key: ai.key,
          childName: child.name,
          age,
          reason,
          feeling,
          interests: profile?.interests ?? [],
          recentCount: recent.data?.length ?? 0,
        }),
      );
      // If the model returned nothing usable, fall back to the kind default.
      plan = cleaned.steps.length ? cleaned : DEFAULT_CORNER_PLAN;
    } catch {
      plan = DEFAULT_CORNER_PLAN;
    }
  }

  // One active corner per child — close any existing first.
  await supabase.from("corners").update({ status: "ended", ended_at: nowIso() }).eq("child_id", childId).eq("status", "active");
  const { error } = await supabase.from("corners").insert({
    household_id,
    child_id: childId,
    reason,
    feeling,
    duration_minutes: minutes,
    plan: plan as unknown as Json,
    status: "active",
  });
  if (error && error.code !== "23505") throw new Error(error.message);
  revalidatePath(`/app/children/${childId}`);
}

/** End a corner (the parent closes it after the timer / a reflection). */
export async function endCorner(id: string, childId: string) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("corners")
    .update({ status: "done", ended_at: nowIso() })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/app/children/${childId}`);
}

export type TidesResult = { ok: boolean; error?: string; result?: TidesInsight };

/** Tides — generate a fresh pattern insight for a child from their corner/Anchor +
 *  check-in history. Works on demand even before the tides_insights cache table
 *  exists (the cache write is best-effort). */
export async function generateTides(childId: string): Promise<TidesResult> {
  await requireUser();
  const household_id = await myHouseholdId();
  const ai = await getHouseholdAi(household_id);
  if (!ai?.enabled) {
    return { ok: false, error: "Turn on the AI companion and add your Anthropic key in Settings first." };
  }
  const supabase = await createClient();
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [{ data: child }, { data: sessions }, { data: checkIns }] = await Promise.all([
    supabase.from("children").select("name, birthday").eq("id", childId).maybeSingle(),
    supabase.from("corners").select("started_at, reason, feeling").eq("child_id", childId).gte("started_at", since).order("started_at", { ascending: false }).limit(30),
    supabase.from("check_ins").select("feeling, created_at").eq("child_id", childId).gte("created_at", since).order("created_at", { ascending: false }).limit(60),
  ]);
  if (!child) return { ok: false, error: "Child not found." };

  const sCount = (sessions ?? []).length + (checkIns ?? []).length;
  if (sCount < 3) {
    return {
      ok: true,
      result: {
        enough_data: false,
        summary: `Harbor needs a little more history for ${child.name} before patterns become clear.`,
        patterns: [],
        suggestion: "As calm-corner sessions and feelings check-ins build up, gentle patterns will appear here.",
      },
    };
  }

  try {
    const result = await buildTidesInsight({
      key: ai.key,
      childName: child.name,
      age: ageFromBirthday(child.birthday),
      sessions: sessions ?? [],
      checkIns: checkIns ?? [],
    });
    // Cache best-effort (table may not exist before migration 0032 is applied).
    try {
      await supabase.from("tides_insights").insert({
        household_id,
        child_id: childId,
        period_start: since.slice(0, 10),
        period_end: new Date().toISOString().slice(0, 10),
        summary: result.summary,
        pattern: result.patterns as unknown as Json,
        suggestion: result.suggestion,
      });
    } catch {
      /* cache table not migrated yet — insight still returned */
    }
    return { ok: true, result };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

export type CornerReportResult = { ok: boolean; error?: string; text?: string };

/** Generate a private parent reflection for a corner, weaving in past corners. */
export async function generateCornerReport(id: string, childId: string): Promise<CornerReportResult> {
  await requireUser();
  const household_id = await myHouseholdId();
  const ai = await getHouseholdAi(household_id);
  if (!ai?.enabled) {
    return { ok: false, error: "Turn on the AI companion and add your Anthropic key in Settings first." };
  }
  const supabase = await createClient();
  const { data: corner } = await supabase
    .from("corners")
    .select("reason, duration_minutes, child_id")
    .eq("id", id)
    .maybeSingle();
  if (!corner) return { ok: false, error: "Corner not found." };
  const { data: child } = await supabase.from("children").select("name, birthday").eq("id", childId).maybeSingle();
  const { data: history } = await supabase
    .from("corners")
    .select("reason, started_at")
    .eq("child_id", childId)
    .neq("id", id)
    .order("started_at", { ascending: false })
    .limit(8);

  try {
    const raw = await buildCornerReport({
      key: ai.key,
      childName: child?.name ?? "your child",
      age: ageFromBirthday(child?.birthday),
      reason: corner.reason,
      durationMinutes: corner.duration_minutes,
      history: history ?? [],
    });
    const text = raw.trim().slice(0, 1000); // cap so a long reflection can't overflow the card
    if (!text) return { ok: false, error: "The AI didn't return a reflection — try again." };
    await supabase.from("corners").update({ report: text }).eq("id", id);
    revalidatePath(`/app/children/${childId}`);
    return { ok: true, text };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

// ── Quick Capture (flyer/email/photo → events, groceries, to-dos) ────────────
export type ScanResult = { ok: boolean; error?: string; result?: CaptureResult };

/** Read a pasted text and/or an uploaded photo and extract proposed items. The
 *  Anthropic key stays server-side; nothing is saved until the parent confirms. */
export async function scanCapture(formData: FormData): Promise<ScanResult> {
  await requireUser();
  const household_id = await myHouseholdId();
  const ai = await getHouseholdAi(household_id);
  if (!ai?.enabled) {
    return { ok: false, error: "Turn on the AI companion and add your Anthropic key in Settings first." };
  }
  const supabase = await createClient();
  const text = str(formData.get("text"));
  const file = formData.get("photo");
  let image: { data: string; mediaType: ReturnType<typeof imgType> } | null = null;
  function imgType(t: string) {
    return isCaptureImageType(t) ? t : "image/jpeg";
  }
  if (file instanceof File && file.size > 0) {
    if (file.size > 5 * 1024 * 1024) return { ok: false, error: "That image is too large — please use one under 5MB." };
    if (!isCaptureImageType(file.type)) return { ok: false, error: "Please use a JPEG, PNG, GIF, or WebP image." };
    const buf = Buffer.from(await file.arrayBuffer());
    image = { data: buf.toString("base64"), mediaType: imgType(file.type) };
  }
  if (!text && !image) return { ok: false, error: "Add a photo or paste some text first." };

  const { data: kids } = await supabase
    .from("children")
    .select("name")
    .eq("household_id", household_id)
    .is("deleted_at", null);
  // The client passes its local date so "tomorrow"/"next Friday" resolve in the
  // family's timezone, not the server's UTC day.
  const clientToday = str(formData.get("today"));
  const todayISO = clientToday && /^\d{4}-\d{2}-\d{2}$/.test(clientToday) ? clientToday : new Date().toISOString().slice(0, 10);
  try {
    const result = await extractFromCapture({
      key: ai.key,
      text,
      image,
      todayISO,
      childNames: (kids ?? []).map((k) => k.name),
    });
    return { ok: true, result };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

/** Insert the items the parent confirmed from a capture. Household-scoped.
 *  tzOffsetMinutes is the browser's getTimezoneOffset() so a flyer's "3:00 PM"
 *  is stored as the correct instant for the family's timezone, not the server's. */
export async function applyCapture(
  items: CaptureResult,
  _tzOffsetMinutes = 0,
): Promise<{ ok: boolean; added: number; error?: string }> {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  const household_id = household.id;
  const supabase = await createClient();
  // Interpret captured times in the FAMILY timezone (not the capturing device's), so an
  // AI-read flyer's "3:00 PM" lands at 3 PM family-time on every screen.
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  let added = 0;

  try {
    for (const e of (items.events ?? []).slice(0, 25)) {
      // Validate the date FORMAT and VALIDITY before any toISOString() (an invalid
      // date like "2024-13-45" would otherwise throw a RangeError and crash apply).
      if (!e?.title || !/^\d{4}-\d{2}-\d{2}$/.test(e.date ?? "")) continue;
      const time = e.time && /^\d{2}:\d{2}$/.test(e.time) ? e.time : null;
      const ms = wallTimeToUtcMs(`${e.date}T${time ?? "09:00"}`, tz);
      if (!Number.isFinite(ms)) continue;
      const starts_at = new Date(ms).toISOString();
      await supabase.from("events").insert({
        household_id,
        title: String(e.title).slice(0, 120),
        emoji: e.emoji ? String(e.emoji).slice(0, 8) : null,
        location: e.location ? String(e.location).slice(0, 120) : null,
        starts_at,
        all_day: !time,
      });
      added++;
    }
    for (const g of (items.groceries ?? []).slice(0, 50)) {
      if (!g?.name) continue;
      await supabase.from("list_items").insert({
        household_id,
        list_kind: "grocery",
        name: String(g.name).slice(0, 80),
        category: g.category ? String(g.category).slice(0, 40) : null,
      });
      added++;
    }
    for (const t of (items.todos ?? []).slice(0, 25)) {
      if (!t?.title) continue;
      const due = t.due_date && /^\d{4}-\d{2}-\d{2}$/.test(t.due_date) ? t.due_date : new Date().toISOString().slice(0, 10);
      await supabase.from("reminders").insert({ household_id, title: String(t.title).slice(0, 120), due_date: due });
      added++;
    }
  } catch {
    return { ok: false, added, error: "Something went wrong adding those — please try again." };
  }

  if (added > 0) await invalidateBriefs(household_id);
  revalidatePath("/app/calendar");
  revalidatePath("/app/lists");
  return { ok: true, added };
}

// ── Setup checklist ──────────────────────────────────────────────────────────
export async function dismissOnboarding() {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) return;
  const supabase = await createClient();
  const current = (household.settings ?? {}) as Record<string, unknown>;
  await supabase
    .from("households")
    .update({ settings: { ...current, onboardingDismissed: true } as never })
    .eq("id", household.id);
  revalidatePath("/app");
}

// ── Meals + pantry (AI) ──────────────────────────────────────────────────────
export type MealPlanResult = {
  ok: boolean;
  error?: string;
  added?: number;
  groceryAdded?: number;
  usedPantry?: boolean;
};

/** Add an on-hand ingredient to the pantry (reuses list_items, kind='pantry'). */
export async function addPantryItem(formData: FormData) {
  await requireUser();
  const household_id = await myHouseholdId();
  const name = String(formData.get("name") || "").trim();
  if (!name) return;
  const supabase = await createClient();
  const { error } = await supabase.from("list_items").insert({
    household_id,
    name: name.slice(0, 80),
    quantity: str(formData.get("quantity")),
    category: str(formData.get("category")),
    list_kind: "pantry",
    added_by_label: "Pantry",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/app/pantry");
}

export async function deletePantryItem(id: string) {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("list_items").update({ deleted_at: nowIso() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/pantry");
}

/** AI meal-plan generation: fills the next 7 days' open dinner slots with
 *  kid-friendly suggestions from Haiku. Cost-careful (one small structured call). */
export async function generateMealPlan(): Promise<MealPlanResult> {
  await requireUser();
  const household_id = await myHouseholdId();
  const ai = await getHouseholdAi(household_id);
  if (!ai || !ai.enabled) {
    return { ok: false, error: "Turn on the AI companion and add your Anthropic key in Settings first." };
  }
  const supabase = await createClient();
  const r = await planDinners(supabase, household_id, ai.key);
  if (r.error) return { ok: false, error: r.error };
  if (r.added === 0) return { ok: false, error: "You already have dinners planned for the next week." };
  revalidatePath("/app/meals");
  revalidatePath("/app/lists");
  return { ok: true, added: r.added, groceryAdded: r.groceryAdded, usedPantry: r.usedPantry };
}

export type SuggestChoresResult = { ok: boolean; error?: string; added?: number };

/** AI chore suggestions — age-aware (from the child's birthday). Inserts a handful
 *  of fresh, age-appropriate chores the parent can keep or remove. */
export async function suggestChores(childId: string): Promise<SuggestChoresResult> {
  await requireUser();
  const household_id = await myHouseholdId();
  const ai = await getHouseholdAi(household_id);
  if (!ai || !ai.enabled) {
    return { ok: false, error: "Turn on the AI companion and add your Anthropic key in Settings first." };
  }
  const supabase = await createClient();
  const { data: child } = await supabase
    .from("children")
    .select("name, birthday")
    .eq("id", childId)
    .maybeSingle();
  if (!child) return { ok: false, error: "Child not found." };

  let age: number | null = null;
  if (child.birthday) {
    const b = new Date(`${child.birthday}T00:00:00`);
    const now = new Date();
    age =
      now.getFullYear() -
      b.getFullYear() -
      (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate()) ? 1 : 0);
  }

  const { data: existing } = await supabase
    .from("chores")
    .select("title")
    .eq("child_id", childId)
    .is("deleted_at", null);
  const have = (existing ?? []).map((c) => c.title);
  const haveLower = new Set(have.map((h) => h.toLowerCase().trim()));

  try {
    const res = await haikuJson<{ chores: { title: string; icon: string; points: number }[] }>({
      key: ai.key,
      maxTokens: 600,
      system:
        "You suggest age-appropriate household chores for kids. Each chore: a short title, one fitting emoji icon, and a fair star value 2–15 based on effort. Keep them realistic, varied, and safe for the child's age.",
      prompt: `Suggest 5 chores for ${child.name}${age != null ? `, age ${age}` : ""}. Do NOT repeat any of these they already have: ${have.join(", ") || "none"}.`,
      toolName: "suggest_chores",
      schema: {
        type: "object",
        properties: {
          chores: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                icon: { type: "string" },
                points: { type: "number" },
              },
              required: ["title", "icon", "points"],
            },
          },
        },
        required: ["chores"],
      },
    });

    const fresh = (res.chores ?? [])
      .filter((c) => c.title?.trim() && !haveLower.has(c.title.toLowerCase().trim()))
      .slice(0, 6);
    if (!fresh.length) return { ok: false, error: "No fresh suggestions — try again." };

    const { data: ord } = await supabase
      .from("chores")
      .select("sort_order")
      .eq("child_id", childId)
      .order("sort_order", { ascending: false })
      .limit(1);
    let so = ((ord?.[0]?.sort_order as number) ?? -1) + 1;
    const { error } = await supabase.from("chores").insert(
      fresh.map((c) => ({
        household_id,
        child_id: childId,
        title: c.title.trim().slice(0, 60),
        icon: (c.icon || "✅").slice(0, 8),
        points: Math.max(0, Math.min(50, Math.round(c.points || 5))),
        sort_order: so++,
      })),
    );
    if (error) throw new Error(error.message);
    revalidatePath(`/app/children/${childId}`);
    return { ok: true, added: fresh.length };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

export type InsightResult = { ok: boolean; error?: string; text?: string };

/** AI family insight — a warm narrative over the last 2 weeks of completions +
 *  feelings, with gentle suggestions. On-demand (only spends when clicked). */
export async function generateInsight(): Promise<InsightResult> {
  await requireUser();
  const household_id = await myHouseholdId();
  const ai = await getHouseholdAi(household_id);
  if (!ai || !ai.enabled) {
    return { ok: false, error: "Turn on the AI companion and add your Anthropic key in Settings first." };
  }
  const supabase = await createClient();
  const { data: children } = await supabase
    .from("children")
    .select("id, name")
    .eq("household_id", household_id)
    .is("deleted_at", null);
  const ids = (children ?? []).map((c) => c.id);
  if (!ids.length) return { ok: false, error: "Add a child first." };

  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [{ data: completions }, { data: checkins }] = await Promise.all([
    supabase.from("reward_log").select("created_at, delta, child_id").in("child_id", ids).gt("delta", 0).gte("created_at", since),
    supabase.from("check_ins").select("feeling, created_at, child_id").in("child_id", ids).gte("created_at", since),
  ]);

  const lines = (children ?? []).map((c) => {
    const comp = (completions ?? []).filter((x) => x.child_id === c.id).length;
    const feels = (checkins ?? []).filter((x) => x.child_id === c.id);
    const fc = new Map<string, number>();
    feels.forEach((f) => fc.set(f.feeling, (fc.get(f.feeling) ?? 0) + 1));
    const top =
      [...fc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([f, n]) => `${f}×${n}`).join(", ") ||
      "no check-ins";
    return `${c.name}: ${comp} tasks done in 2 weeks; feelings: ${top}`;
  });

  try {
    const text = await haikuText({
      key: ai.key,
      maxTokens: 320,
      system:
        "You are Harbor, a warm, supportive family insights assistant. From two weeks of data, write 3–4 short sentences: what's going well, any gentle rhythm/pattern, and 1–2 concrete kind suggestions. Frame everything as structure and encouragement — never labels or diagnosis.",
      prompt: `Family over the last 2 weeks:\n${lines.join("\n")}\n\nWrite the insight.`,
    });
    if (!text) return { ok: false, error: "The AI didn't return a summary — try again." };
    return { ok: true, text };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

export type ProfileResult = { ok: boolean; error?: string };

/** Build/refresh a child's AI profile from their data (+ an optional parent note).
 *  One Haiku call; the profile syncs to the wall and powers offline encouragement. */
export async function buildChildProfile(childId: string, note: string | null): Promise<ProfileResult> {
  await requireUser();
  const household_id = await myHouseholdId();
  const ai = await getHouseholdAi(household_id);
  if (!ai || !ai.enabled) {
    return { ok: false, error: "Turn on the AI companion and add your Anthropic key in Settings first." };
  }
  const supabase = await createClient();
  const { data: child } = await supabase.from("children").select("name, birthday").eq("id", childId).maybeSingle();
  if (!child) return { ok: false, error: "Child not found." };

  let age: number | null = null;
  if (child.birthday) {
    const b = new Date(`${child.birthday}T00:00:00`);
    const now = new Date();
    age =
      now.getFullYear() -
      b.getFullYear() -
      (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate()) ? 1 : 0);
  }

  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ data: checkins }, { data: completions }, { data: routines }, { data: chores }] = await Promise.all([
    supabase.from("check_ins").select("feeling").eq("child_id", childId).gte("created_at", since),
    supabase.from("reward_log").select("delta").eq("child_id", childId).gt("delta", 0).gte("created_at", since),
    supabase.from("routines").select("name").eq("child_id", childId).is("deleted_at", null),
    supabase.from("chores").select("title").eq("child_id", childId).is("deleted_at", null),
  ]);
  const fc = new Map<string, number>();
  (checkins ?? []).forEach((c) => fc.set(c.feeling, (fc.get(c.feeling) ?? 0) + 1));
  const feelings =
    [...fc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f, n]) => `${f}×${n}`).join(", ") || "no check-ins";
  const routineNames = (routines ?? []).map((r) => r.name).join(", ") || "none";
  const choreNames = (chores ?? []).map((c) => c.title).join(", ") || "none";

  try {
    const res = await haikuJson<{
      summary: string;
      interests: string[];
      motivators: string[];
      encouragement: string[];
    }>({
      key: ai.key,
      maxTokens: 800,
      system:
        "You build a brief, warm profile of a child to help a family wall app personalize encouragement. Be positive, specific, and age-appropriate. interests = things they likely enjoy. motivators = what helps them follow through (e.g. 'clear steps', 'a visual timer', 'specific praise'). encouragement = 5 short, warm, kid-facing cheer lines (max ~12 words each), second person, varied — the kind a caring grown-up would say.",
      prompt: `Child: ${child.name}${age != null ? `, age ${age}` : ""}. Last 30 days — tasks finished: ${(completions ?? []).length}; feelings logged: ${feelings}. Their routines: ${routineNames}. Their chores: ${choreNames}.${note ? `\nParent note: ${note}` : ""}\nBuild the profile.`,
      toolName: "save_profile",
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          interests: { type: "array", items: { type: "string" } },
          motivators: { type: "array", items: { type: "string" } },
          encouragement: { type: "array", items: { type: "string" } },
        },
        required: ["summary", "interests", "motivators", "encouragement"],
      },
    });

    const profile = {
      summary: (res.summary || "").slice(0, 400),
      interests: (res.interests || []).map((s) => s.slice(0, 40)).slice(0, 8),
      motivators: (res.motivators || []).map((s) => s.slice(0, 60)).slice(0, 6),
      encouragement: (res.encouragement || []).map((s) => s.slice(0, 120)).filter(Boolean).slice(0, 6),
      note: note || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("children").update({ ai_profile: profile }).eq("id", childId);
    if (error) throw new Error(error.message);
    revalidatePath(`/app/children/${childId}`);
    revalidatePath("/app");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: aiErrorMessage(e) };
  }
}

/** Save the AI companion config (Anthropic key + enabled). The key is kept when
 *  the field is left blank, so toggling 'enabled' doesn't require re-entering it. */
export async function saveAiConfig(formData: FormData) {
  await requireUser();
  const household_id = await myHouseholdId();
  const supabase = await createClient();
  const enabled = formData.get("ai_enabled") === "on";
  const rawKey = str(formData.get("anthropic_api_key"));
  const row: {
    household_id: string;
    enabled: boolean;
    updated_at: string;
    anthropic_api_key?: string | null;
  } = { household_id, enabled, updated_at: new Date().toISOString() };
  if (formData.get("clear_key") === "on") row.anthropic_api_key = null;
  else if (rawKey) row.anthropic_api_key = rawKey;
  const { error } = await supabase.from("ai_config").upsert(row, { onConflict: "household_id" });
  if (error) throw new Error(error.message);
  revalidatePath("/app/settings");
}

/** Find an existing auth user by email (admin only) — for inviting a co-parent who
 *  already has a Harbor account. Scans a few pages; fine for small households. */
async function findAuthUserByEmail(
  admin: ReturnType<typeof createAdminClient>,
  email: string,
): Promise<{ id: string } | null> {
  const target = email.toLowerCase();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message); // distinct from "not found" so the caller can say so
    if (!data?.users?.length) return null;
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === target);
    if (hit) return { id: hit.id };
    if (data.users.length < 200) return null;
  }
  return null;
}

/** Invite a co-parent / second guardian (§9.2.11). Owner-only. Sends a Supabase
 *  invite email (or links an existing account) and adds them to household_members.
 *  Their access flows through the widened household_is_mine. */
export async function inviteCoParent(
  _prev: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  const profile = await requireUser();
  const household = await getMyHousehold();
  if (!household) return { error: "No household found." };
  if (household.owner_id !== profile.id) return { error: "Only the household owner can add guardians." };

  const email = (str(formData.get("email")) ?? "").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  if (!serverEnv.serviceRoleKey) {
    return { error: "Invites need SUPABASE_SERVICE_ROLE_KEY set in the environment." };
  }

  const admin = createAdminClient();
  // Invite (creates the auth user; a trigger makes their profile). If they already
  // have an account the invite errors — fall back to linking the existing user.
  let memberId: string | null = null;
  let invitedNew = false;
  const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${env.siteUrl}/login`,
  });
  if (invited?.user) {
    memberId = invited.user.id;
    invitedNew = true;
  } else {
    let existing: { id: string } | null = null;
    try {
      existing = await findAuthUserByEmail(admin, email);
    } catch {
      return { error: "Couldn't reach the account service to check that email. Please try again in a moment." };
    }
    if (!existing) {
      return {
        error:
          (inviteErr?.message ?? "Invite failed.") +
          " (Email delivery requires SMTP configured in Supabase Auth settings.)",
      };
    }
    memberId = existing.id;
  }

  if (memberId === profile.id) return { error: "That's already your account." };

  const { error: memErr } = await admin
    .from("household_members")
    .upsert({ household_id: household.id, profile_id: memberId, role: "guardian" }, { onConflict: "household_id,profile_id" });
  if (memErr) return { error: memErr.message };

  revalidatePath("/app/settings");
  return {
    success: invitedNew
      ? `Invited ${email}. They'll get an email to set a password, then they can sign in.`
      : `${email} already had a Harbor account — added as a guardian. They can sign in now.`,
  };
}

