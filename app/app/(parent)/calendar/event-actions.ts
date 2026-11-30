"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { deleteRemote, pushHousehold } from "@/lib/google/push";
import { defaultCalendarId, pickCalendar, writableCalendars } from "@/lib/calendar/writable";
import { partsInTz, tzFromSettings, wallTimeToUtcMs } from "@/lib/tz";
import { civil, dayNum, dayNumOfKey, formatRRule, keyOfDay, parseRRule, weekdayOf, type ByDay, type RRule } from "@/lib/calendar/rrule";

// Harbor 3 · P2a — the phone's calendar edits. One event can be for any mix of kids and grown-ups,
// repeat by a real rule, and be changed or removed for one date, this-and-following, or the whole
// series. Every action RETURNS an honest result for the toast (ActionForm / useQuickAction).
// P2b-2: an event can live in a connected Google calendar ("calendar" in the form). Writes here
// are marked for Google by a DB trigger and sent right after (pushHousehold); the cron retries.

export type EventResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };
export type EditScope = "one" | "following" | "all";

type Db = Awaited<ReturnType<typeof createClient>>;

const clip = (v: unknown, max: number): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: unknown): v is string => typeof v === "string" && /^\d{2}:\d{2}$/.test(v);

async function ctx() {
  await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  const supabase = await createClient();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  return { household, supabase, tz };
}

function touch() {
  revalidatePath("/app");
  revalidatePath("/app/plan");
  revalidatePath("/app/calendar");
}

/** Cached screensaver briefs mention events — drop them so an edit can't linger there. */
async function invalidateBriefs(householdId: string) {
  try {
    await createAdminClient().from("ai_briefs").delete().eq("household_id", householdId);
  } catch {
    /* keyless/offline — refreshes tomorrow */
  }
}

/** Only real members of this family (kids or grown-ups), each once, in the order picked. */
async function validMembers(supabase: Db, householdId: string, ids: string[]): Promise<string[]> {
  const want = [...new Set(ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 30);
  if (!want.length) return [];
  const [{ data: kids }, { data: people }] = await Promise.all([
    supabase.from("children").select("id").eq("household_id", householdId).in("id", want),
    supabase.from("people").select("id").eq("household_id", householdId).in("id", want),
  ]);
  const ok = new Set([...(kids ?? []), ...(people ?? [])].map((r) => r.id));
  return want.filter((id) => ok.has(id));
}

/** The repeat rule the form describes (null = doesn't repeat). Weekly rules always include the
 *  start's weekday so the series starts on one of its own days. */
function ruleFromForm(fd: FormData, startKey: string): RRule | null {
  const repeat = String(fd.get("repeat") ?? "none");
  if (repeat === "none" || !repeat) return null;
  // A rule the simple choices can't show, kept exactly as it was.
  if (repeat === "keep") return parseRRule(String(fd.get("rrule_raw") ?? ""));
  const start = dayNumOfKey(startKey);
  const startWd = weekdayOf(start);
  let rule: RRule;
  if (repeat === "daily") rule = { freq: "DAILY", interval: 1, wkst: 1 };
  else if (repeat === "weekdays") rule = { freq: "WEEKLY", interval: 1, wkst: 1, byDay: [1, 2, 3, 4, 5].map((wd) => ({ wd })) };
  else if (repeat === "weekly" || repeat === "biweekly") {
    const days = fd
      .getAll("days")
      .map((d) => Number(d))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    const set = [...new Set(days.length ? days : [startWd])].sort();
    if (!set.includes(startWd)) set.push(startWd);
    rule = { freq: "WEEKLY", interval: repeat === "biweekly" ? 2 : 1, wkst: 1, byDay: set.sort().map((wd) => ({ wd })) };
  } else if (repeat === "monthly") {
    const mode = String(fd.get("monthly_mode") ?? "date");
    const c = civil(start);
    if (mode === "nth" || mode === "last") {
      const n = mode === "last" ? -1 : Math.ceil(c.d / 7);
      rule = { freq: "MONTHLY", interval: 1, wkst: 1, byDay: [{ wd: startWd, n } as ByDay] };
    } else rule = { freq: "MONTHLY", interval: 1, wkst: 1, byMonthDay: [c.d] };
  } else if (repeat === "yearly") rule = { freq: "YEARLY", interval: 1, wkst: 1 };
  else return null;

  const ends = String(fd.get("ends") ?? "never");
  if (ends === "on" && isDate(fd.get("until_date")) && String(fd.get("until_date")) >= startKey) {
    rule.until = { date: String(fd.get("until_date")) };
  } else if (ends === "after") {
    const n = Number(fd.get("count"));
    if (Number.isInteger(n) && n >= 1) rule.count = Math.min(n, 999);
  }
  return rule;
}

type Parsed = {
  row: {
    title: string;
    emoji: string | null;
    notes: string | null;
    location: string | null;
    assignee_ids: string[];
    all_day: boolean;
    starts_at: string;
    ends_at: string;
    is_countdown: boolean;
    is_private: boolean;
    tzid: string;
  };
  /** The Google calendar it lives in (null = Harbor only; undefined = the form didn't say — keep it). */
  calendar: string | null | undefined;
  startKey: string;
  startTime: string;
  rule: RRule | null;
};

async function parseForm(fd: FormData, supabase: Db, householdId: string, tz: string): Promise<Parsed | { error: string }> {
  const title = clip(fd.get("title"), 120);
  if (!title) return { error: "Give it a name." };
  const startKey = fd.get("start_date");
  if (!isDate(startKey)) return { error: "Pick a day." };
  const allDay = fd.get("all_day") === "on";
  const endKey = isDate(fd.get("end_date")) ? String(fd.get("end_date")) : startKey;
  let startsMs: number;
  let endsMs: number;
  let startTime = "00:00";
  if (allDay) {
    if (endKey < startKey) return { error: "It ends before it starts." };
    startsMs = wallTimeToUtcMs(`${startKey}T00:00`, tz);
    endsMs = wallTimeToUtcMs(`${keyOfDay(dayNumOfKey(endKey) + 1)}T00:00`, tz); // exclusive end
  } else {
    startTime = isTime(fd.get("start_time")) ? String(fd.get("start_time")) : "09:00";
    startsMs = wallTimeToUtcMs(`${startKey}T${startTime}`, tz);
    const endTime = isTime(fd.get("end_time")) ? String(fd.get("end_time")) : null;
    endsMs = endTime ? wallTimeToUtcMs(`${endKey}T${endTime}`, tz) : startsMs + 3_600_000;
    if (endsMs <= startsMs) {
      if (endKey === startKey && endTime) return { error: "It ends before it starts." };
      endsMs = startsMs + 3_600_000;
    }
  }
  if (!Number.isFinite(startsMs) || !Number.isFinite(endsMs)) return { error: "That date doesn't look right." };
  const who = await validMembers(supabase, householdId, fd.getAll("who").map(String));
  const calendar = fd.has("calendar") ? pickCalendar(fd.get("calendar"), await writableCalendars(supabase, householdId)) : undefined;
  return {
    calendar,
    row: {
      title,
      emoji: clip(fd.get("emoji"), 8),
      notes: clip(fd.get("notes"), 2000),
      location: clip(fd.get("location"), 160),
      assignee_ids: who,
      all_day: allDay,
      starts_at: new Date(startsMs).toISOString(),
      ends_at: new Date(endsMs).toISOString(),
      is_countdown: fd.get("countdown") === "on",
      is_private: fd.get("private") === "on",
      tzid: tz,
    },
    startKey,
    startTime,
    rule: ruleFromForm(fd, startKey),
  };
}

type Stored = {
  id: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  rrule: string | null;
  exdates: string[] | null;
  tzid: string | null;
  source_id: string | null;
  external_uid: string | null;
  read_only: boolean;
  recurrence_parent_id: string | null;
  recurrence_date: string | null;
};

async function load(supabase: Db, householdId: string, id: string): Promise<Stored | null> {
  const { data } = await supabase
    .from("events")
    .select("id, starts_at, ends_at, all_day, rrule, exdates, tzid, source_id, external_uid, read_only, recurrence_parent_id, recurrence_date")
    .eq("id", id)
    .eq("household_id", householdId)
    .is("deleted_at", null)
    .maybeSingle();
  return (data as Stored | null) ?? null;
}

/** The local day (YYYY-MM-DD) and minutes of an instant in `tz`. */
function local(iso: string, tz: string): { key: string; day: number } {
  const p = partsInTz(Date.parse(iso), tz);
  const day = dayNum(p.year, p.month, p.day);
  return { key: keyOfDay(day), day };
}

/** A copy of a rule that stops the day before `beforeKey` (COUNT turns into that UNTIL). */
function endingBefore(rule: RRule, beforeKey: string): RRule {
  return { ...rule, count: undefined, until: { date: keyOfDay(dayNumOfKey(beforeKey) - 1) } };
}

/** An event moving to another calendar leaves the old Google calendar (best-effort — if Google
 *  can't be reached the copy there stays, and Harbor's event carries on in its new home). Its
 *  single-date changes move with it. */
async function leaveOldCalendar(supabase: Db, before: Stored, to: string | null) {
  if (before.source_id === to) return;
  if (before.source_id && before.external_uid) {
    try {
      await deleteRemote(createAdminClient(), before.source_id, before.external_uid);
    } catch {
      /* best-effort */
    }
  }
  await supabase
    .from("events")
    .update({ source_id: to, external_uid: null, remote_etag: null, origin: "harbor" })
    .eq("recurrence_parent_id", before.id)
    .is("deleted_at", null);
}

// ── Create / edit ───────────────────────────────────────────────────────────
/** Add an event (no id) or change one. For a repeating event, `occurrence` is the date that was
 *  tapped and `scope` says how far the change reaches. */
export async function saveCalendarEvent(
  id: string | null,
  occurrence: string | null,
  formData: FormData,
): Promise<EventResult> {
  const { household, supabase, tz } = await ctx();
  const parsed = await parseForm(formData, supabase, household.id, tz);
  if ("error" in parsed) return { ok: false, error: parsed.error };
  const { row, rule } = parsed;
  const scope = (String(formData.get("scope") ?? "all") as EditScope) || "all";

  // New event.
  if (!id) {
    const { data, error } = await supabase
      .from("events")
      .insert({
        ...row,
        household_id: household.id,
        rrule: rule ? formatRRule(rule) : null,
        source_id: parsed.calendar === undefined ? defaultCalendarId(household.settings, await writableCalendars(supabase, household.id)) : parsed.calendar,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Couldn't add that event. Try again." };
    await pushHousehold(household.id);
    await invalidateBriefs(household.id);
    touch();
    return { ok: true, id: data.id, message: `${row.title} is on the calendar` };
  }

  const before = await load(supabase, household.id, id);
  if (!before) return { ok: false, error: "That event isn't there anymore." };
  if (before.read_only) return { ok: false, error: "That event comes from a calendar Harbor can't change — edit it there." };

  // An edited single date of a series is just itself.
  if (before.recurrence_parent_id) {
    const { error } = await supabase.from("events").update({ ...row, rrule: null }).eq("id", id);
    if (error) return { ok: false, error: "Couldn't save that. Try again." };
    await pushHousehold(household.id);
    await invalidateBriefs(household.id);
    touch();
    return { ok: true, message: "Saved for that day" };
  }

  const series = parseRRule(before.rrule);
  const zone = before.tzid || tz;
  const first = local(before.starts_at, zone);
  const occ = occurrence && isDate(occurrence) ? occurrence : first.key;

  // "Only this date" → an override row for that date.
  if (series && scope === "one") {
    const { error } = await supabase.from("events").insert({
      ...row,
      household_id: household.id,
      rrule: null,
      recurrence_parent_id: id,
      recurrence_date: occ,
      source_id: before.source_id,
    });
    if (error) return { ok: false, error: "Couldn't change just that day. Try again." };
    await pushHousehold(household.id);
    await invalidateBriefs(household.id);
    touch();
    return { ok: true, message: "Changed for that day only" };
  }

  // "This and following" (from a later date) → end the old series the day before and start a new one.
  if (series && scope === "following" && occ > first.key) {
    const newRule = rule ?? null;
    const { data: created, error: insErr } = await supabase
      .from("events")
      .insert({
        ...row,
        household_id: household.id,
        rrule: newRule ? formatRRule(newRule) : null,
        exdates: (before.exdates ?? []).filter((d) => d >= occ),
        source_id: parsed.calendar === undefined ? before.source_id : parsed.calendar,
      })
      .select("id")
      .single();
    if (insErr || !created) return { ok: false, error: "Couldn't change the rest of the series. Try again." };
    const { error } = await supabase
      .from("events")
      .update({ rrule: formatRRule(endingBefore(series, occ)), exdates: (before.exdates ?? []).filter((d) => d < occ) })
      .eq("id", id);
    if (error) return { ok: false, error: "Couldn't change the rest of the series. Try again." };
    // Single-date edits after the split belonged to the old series' future — retire them.
    await supabase
      .from("events")
      .update({ deleted_at: new Date().toISOString() })
      .eq("recurrence_parent_id", id)
      .gte("recurrence_date", occ)
      .is("deleted_at", null);
    await pushHousehold(household.id);
    await invalidateBriefs(household.id);
    touch();
    return { ok: true, id: created.id, message: "Changed from that day on" };
  }

  // The whole event / series. For a series edited from a later date, the series keeps its first
  // day, shifted by however many days that date moved.
  let next = { ...row };
  if (series) {
    const shift = dayNumOfKey(parsed.startKey) - dayNumOfKey(occ);
    const seriesStartKey = keyOfDay(first.day + shift);
    const durMs = Date.parse(row.ends_at) - Date.parse(row.starts_at);
    const startMs = row.all_day ? wallTimeToUtcMs(`${seriesStartKey}T00:00`, tz) : wallTimeToUtcMs(`${seriesStartKey}T${parsed.startTime}`, tz);
    next = { ...row, starts_at: new Date(startMs).toISOString(), ends_at: new Date(startMs + durMs).toISOString() };
  }
  const target = parsed.calendar === undefined ? before.source_id : parsed.calendar;
  const moving = before.source_id !== target;
  if (moving) await leaveOldCalendar(supabase, before, target);
  const { error } = await supabase
    .from("events")
    .update({
      ...next,
      rrule: rule ? formatRRule(rule) : null,
      // Moved by the family, it's Harbor's own now (removing that calendar later keeps it).
      ...(moving ? { source_id: target, external_uid: null, remote_etag: null, origin: "harbor" } : {}),
    })
    .eq("id", id)
    .eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save that event. Try again." };
  await pushHousehold(household.id);
  await invalidateBriefs(household.id);
  touch();
  return { ok: true, message: series ? "Saved for every date" : "Event saved" };
}

// ── Delete / undo ───────────────────────────────────────────────────────────
export async function deleteCalendarEvent(id: string, occurrence: string | null, scope: EditScope): Promise<EventResult> {
  const { household, supabase, tz } = await ctx();
  const ev = await load(supabase, household.id, id);
  if (!ev) return { ok: false, error: "That event isn't there anymore." };
  if (ev.read_only) return { ok: false, error: "That event comes from a calendar Harbor can't change — remove it there." };
  const now = new Date().toISOString();

  // A single moved date: drop it and keep its date skipped in the series.
  if (ev.recurrence_parent_id) {
    const parent = await load(supabase, household.id, ev.recurrence_parent_id);
    await supabase.from("events").update({ deleted_at: now }).eq("id", id);
    if (parent && ev.recurrence_date) {
      const ex = [...new Set([...(parent.exdates ?? []), ev.recurrence_date])].sort();
      await supabase.from("events").update({ exdates: ex }).eq("id", parent.id);
    }
    await pushHousehold(household.id);
    touch();
    return { ok: true, message: "Removed that day" };
  }

  const series = parseRRule(ev.rrule);
  const first = local(ev.starts_at, ev.tzid || tz).key;
  const occ = occurrence && isDate(occurrence) ? occurrence : first;

  if (series && scope === "one") {
    const ex = [...new Set([...(ev.exdates ?? []), occ])].sort();
    const { error } = await supabase.from("events").update({ exdates: ex }).eq("id", id);
    if (error) return { ok: false, error: "Couldn't remove that day." };
    await supabase.from("events").update({ deleted_at: now }).eq("recurrence_parent_id", id).eq("recurrence_date", occ).is("deleted_at", null);
    await pushHousehold(household.id);
    await invalidateBriefs(household.id);
    touch();
    return { ok: true, message: "Removed that day" };
  }

  if (series && scope === "following" && occ > first) {
    const { error } = await supabase.from("events").update({ rrule: formatRRule(endingBefore(series, occ)) }).eq("id", id);
    if (error) return { ok: false, error: "Couldn't end the series there." };
    await supabase.from("events").update({ deleted_at: now }).eq("recurrence_parent_id", id).gte("recurrence_date", occ).is("deleted_at", null);
    await pushHousehold(household.id);
    await invalidateBriefs(household.id);
    touch();
    return { ok: true, message: "Removed from that day on" };
  }

  // Everything.
  const { error } = await supabase.from("events").update({ deleted_at: now }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't delete that event." };
  await supabase.from("events").update({ deleted_at: now }).eq("recurrence_parent_id", id).is("deleted_at", null);
  await pushHousehold(household.id);
  await invalidateBriefs(household.id);
  touch();
  return { ok: true, message: series ? "Deleted every date" : "Event deleted" };
}

/** Undo for deleteCalendarEvent: brings back a whole event, or un-skips one date. */
export async function undoDeleteCalendarEvent(id: string, occurrence: string | null, scope: EditScope): Promise<EventResult> {
  const { household, supabase } = await ctx();
  if (scope === "one" && occurrence) {
    const { data } = await supabase.from("events").select("exdates").eq("id", id).eq("household_id", household.id).maybeSingle();
    if (data) {
      await supabase
        .from("events")
        .update({ exdates: ((data.exdates as string[] | null) ?? []).filter((d) => d !== occurrence) })
        .eq("id", id);
    }
    await pushHousehold(household.id);
    touch();
    return { ok: true, message: "Back on the calendar" };
  }
  const { error } = await supabase.from("events").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  await pushHousehold(household.id);
  touch();
  return { ok: true, message: "Restored" };
}
