"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { pickColor } from "@/lib/kiosk/colors";
import { normalizeFeedUrl } from "@/lib/calendar/ics";
import { syncIcsSource } from "@/lib/calendar/sources";
import { syncGoogleSource } from "@/lib/google/sync";
import { GoogleAuthError, accountToken, canWrite, listCalendars } from "@/lib/google/api";
import { revokeToken } from "@/lib/google/oauth";
import { writableCalendars } from "@/lib/calendar/writable";
import type { Json } from "@/lib/database.types";

// Harbor 3 · P2b — the family's outside calendars: subscription links (iCloud, Outlook, school/team
// feeds — the link is stored only in calendar_secrets, service role) and connected Google accounts
// (tokens only in calendar_account_secrets). The family sees names, colors, who each is for and how
// it's doing. Every action RETURNS an honest result for the toast.

export type SourceResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

const MAX_SOURCES = 12;
const clip = (v: unknown, max: number): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};

async function ctx() {
  const profile = await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  return { profile, household, supabase: await createClient() };
}

function touch() {
  revalidatePath("/app/calendars");
  revalidatePath("/app/calendar");
  revalidatePath("/app");
}

async function validMembers(supabase: Awaited<ReturnType<typeof createClient>>, householdId: string, ids: string[]) {
  const want = [...new Set(ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 30);
  if (!want.length) return [];
  const [{ data: kids }, { data: people }] = await Promise.all([
    supabase.from("children").select("id").eq("household_id", householdId).in("id", want),
    supabase.from("people").select("id").eq("household_id", householdId).in("id", want),
  ]);
  const ok = new Set([...(kids ?? []), ...(people ?? [])].map((r) => r.id));
  return want.filter((id) => ok.has(id));
}

/** The source, only if it's this family's. */
async function mine(supabase: Awaited<ReturnType<typeof createClient>>, householdId: string, id: string) {
  const { data } = await supabase.from("calendar_sources").select("id, name, kind").eq("id", id).eq("household_id", householdId).maybeSingle();
  return data;
}

export async function addIcsCalendar(formData: FormData): Promise<SourceResult> {
  const { profile, household, supabase } = await ctx();
  const url = normalizeFeedUrl(String(formData.get("url") ?? ""));
  if (!url) return { ok: false, error: "Paste the calendar's link — it starts with webcal:// or https://." };
  const name = clip(formData.get("name"), 60) ?? "Calendar";

  const { data: existing } = await supabase.from("calendar_sources").select("id, color").eq("household_id", household.id).is("deleted_at", null);
  if ((existing ?? []).length >= MAX_SOURCES) return { ok: false, error: `A family can have up to ${MAX_SOURCES} calendars.` };

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false, error: "Calendar links work on the live app." };
  }

  const color = clip(formData.get("color"), 9) ?? pickColor((existing ?? []).map((s) => s.color));
  const { data: created, error } = await supabase
    .from("calendar_sources")
    .insert({
      household_id: household.id,
      kind: "ics",
      name,
      color,
      default_assignee_ids: await validMembers(supabase, household.id, formData.getAll("who").map(String)),
      show_on_wall: formData.get("show_on_wall") === "on",
      busy_only: formData.get("busy_only") === "on",
      read_only: true,
      created_by: profile.id,
    })
    .select("id")
    .single();
  if (error || !created) return { ok: false, error: "Couldn't add that calendar. Try again." };
  const { error: secErr } = await admin.from("calendar_secrets").insert({ source_id: created.id, url });
  if (secErr) {
    await supabase.from("calendar_sources").delete().eq("id", created.id);
    return { ok: false, error: "Couldn't save that link. Try again." };
  }

  const r = await syncIcsSource(created.id, { admin, force: true });
  touch();
  if (!r.ok) return { ok: true, id: created.id, message: `${name} added — ${r.error}` };
  return { ok: true, id: created.id, message: `${name} added — it's on the calendar now` };
}

export async function updateCalendarSource(id: string, formData: FormData): Promise<SourceResult> {
  const { household, supabase } = await ctx();
  if (!(await mine(supabase, household.id, id))) return { ok: false, error: "That calendar isn't there anymore." };
  const patch = {
    name: clip(formData.get("name"), 60) ?? "Calendar",
    color: clip(formData.get("color"), 9),
    default_assignee_ids: await validMembers(supabase, household.id, formData.getAll("who").map(String)),
    show_on_wall: formData.get("show_on_wall") === "on",
    busy_only: formData.get("busy_only") === "on",
  };
  const { error } = await supabase.from("calendar_sources").update(patch).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save that." };

  // A new link (write-only — the old one is never shown back).
  const newUrl = clip(formData.get("url"), 2000);
  if (newUrl) {
    const url = normalizeFeedUrl(newUrl);
    if (!url) return { ok: false, error: "That doesn't look like a calendar link." };
    try {
      const admin = createAdminClient();
      await admin.from("calendar_secrets").update({ url, etag: null, last_modified: null, content_hash: null, fail_count: 0, next_attempt_at: null }).eq("source_id", id);
      await syncIcsSource(id, { admin, force: true });
    } catch {
      return { ok: false, error: "Couldn't save the new link." };
    }
  }
  touch();
  return { ok: true, message: "Saved" };
}

export async function removeCalendarSource(id: string): Promise<SourceResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("calendar_sources").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that calendar." };
  touch();
  return { ok: true, message: "Calendar removed" };
}

export async function restoreCalendarSource(id: string): Promise<SourceResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("calendar_sources").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  try {
    const { data } = await supabase.from("calendar_sources").select("kind").eq("id", id).maybeSingle();
    if (data?.kind === "google") await syncGoogleSource(id, { full: true });
    else await syncIcsSource(id, { force: true });
  } catch {
    /* the background pass picks it up */
  }
  touch();
  return { ok: true, message: "Back" };
}

export async function syncCalendarNow(id: string): Promise<SourceResult> {
  const { household, supabase } = await ctx();
  const src = await mine(supabase, household.id, id);
  if (!src) return { ok: false, error: "That calendar isn't there anymore." };
  const r = src.kind === "google" ? await syncGoogleSource(id) : await syncIcsSource(id, { force: true });
  touch();
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, message: r.changed + r.removed > 0 ? `${src.name} updated` : `${src.name} is up to date` };
}

// ── Google ───────────────────────────────────────────────────────────────────
export type GoogleCalendarChoice = { id: string; name: string; color: string | null; writable: boolean; primary: boolean; on: boolean };
export type GoogleListResult = { ok: true; email: string; calendars: GoogleCalendarChoice[] } | { ok: false; error: string };

const MAX_GOOGLE_PER_ACCOUNT = 10;
const HEX = /^#[0-9a-f]{6}$/i;

/** This family's connected account (never another family's). */
async function myAccount(supabase: Awaited<ReturnType<typeof createClient>>, householdId: string, accountId: string) {
  const { data } = await supabase.from("calendar_accounts").select("id, email, health").eq("id", accountId).eq("household_id", householdId).maybeSingle();
  return data;
}

/** The account's Google calendars, with the ones the family already brings in switched on. */
export async function listGoogleCalendars(accountId: string): Promise<GoogleListResult> {
  const { household, supabase } = await ctx();
  const account = await myAccount(supabase, household.id, accountId);
  if (!account) return { ok: false, error: "That Google account isn't connected anymore." };
  try {
    const admin = createAdminClient();
    const token = await accountToken(admin, accountId);
    const [cals, { data: have }] = await Promise.all([
      listCalendars(token),
      supabase.from("calendar_sources").select("external_id").eq("account_id", accountId).is("deleted_at", null),
    ]);
    const on = new Set((have ?? []).map((r) => r.external_id));
    const calendars = cals
      .filter((c) => !c.hidden || on.has(c.id))
      .map((c) => ({
        id: c.id,
        name: (c.summaryOverride || c.summary || "Calendar").slice(0, 60),
        color: c.backgroundColor && HEX.test(c.backgroundColor) ? c.backgroundColor : null,
        writable: canWrite(c),
        primary: !!c.primary,
        on: on.has(c.id),
      }))
      .sort((a, b) => Number(b.primary) - Number(a.primary) || Number(b.writable) - Number(a.writable) || a.name.localeCompare(b.name));
    return { ok: true, email: account.email, calendars };
  } catch (e) {
    if (e instanceof GoogleAuthError) return { ok: false, error: "Google needs you to sign in again — tap Reconnect." };
    return { ok: false, error: "Couldn't reach Google. Try again in a moment." };
  }
}

/** Bring in exactly these calendars of the account (new ones start syncing; others are removed). */
export async function saveGoogleCalendars(accountId: string, calendarIds: string[]): Promise<SourceResult> {
  const { profile, household, supabase } = await ctx();
  const account = await myAccount(supabase, household.id, accountId);
  if (!account) return { ok: false, error: "That Google account isn't connected anymore." };
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false, error: "Google calendars work on the live app." };
  }
  let cals;
  try {
    cals = await listCalendars(await accountToken(admin, accountId));
  } catch (e) {
    if (e instanceof GoogleAuthError) return { ok: false, error: "Google needs you to sign in again — tap Reconnect." };
    return { ok: false, error: "Couldn't reach Google. Try again in a moment." };
  }
  const want = new Set(calendarIds.filter((id) => cals.some((c) => c.id === id)).slice(0, MAX_GOOGLE_PER_ACCOUNT));
  const { data: existing } = await supabase.from("calendar_sources").select("id, external_id, color").eq("account_id", accountId).is("deleted_at", null);
  const { data: all } = await supabase.from("calendar_sources").select("id, color").eq("household_id", household.id).is("deleted_at", null);
  const haveIds = new Set((existing ?? []).map((r) => r.external_id));

  const added: string[] = [];
  const taken = (all ?? []).map((r) => r.color);
  if ((all ?? []).length - (existing ?? []).length + want.size > MAX_SOURCES + MAX_GOOGLE_PER_ACCOUNT) {
    return { ok: false, error: "That's a lot of calendars — pick the ones the family really uses." };
  }
  for (const c of cals) {
    if (!want.has(c.id) || haveIds.has(c.id)) continue;
    const color = c.backgroundColor && HEX.test(c.backgroundColor) ? c.backgroundColor : pickColor(taken);
    taken.push(color);
    const { data: created, error } = await supabase
      .from("calendar_sources")
      .insert({
        household_id: household.id,
        kind: "google",
        name: (c.summaryOverride || c.summary || "Google Calendar").slice(0, 60),
        color,
        account_id: accountId,
        external_id: c.id,
        read_only: !canWrite(c),
        show_on_wall: true,
        busy_only: false,
        created_by: profile.id,
      })
      .select("id")
      .single();
    if (error || !created) continue;
    await admin.from("calendar_secrets").upsert({ source_id: created.id }, { onConflict: "source_id" });
    added.push(created.id);
  }
  const removed = (existing ?? []).filter((r) => !want.has(r.external_id ?? ""));
  if (removed.length) {
    await supabase
      .from("calendar_sources")
      .update({ deleted_at: new Date().toISOString() })
      .in(
        "id",
        removed.map((r) => r.id),
      );
  }

  // The first read of a new calendar, within reason — the background pass finishes anything left.
  if (added.length) {
    await Promise.race([
      Promise.all(added.map((id) => syncGoogleSource(id, { admin, full: true }).catch(() => null))),
      new Promise((r) => setTimeout(r, 25_000)),
    ]);
  }
  touch();
  const parts = [added.length ? `${added.length} added` : "", removed.length ? `${removed.length} removed` : ""].filter(Boolean);
  return { ok: true, message: parts.length ? `Google calendars: ${parts.join(", ")}` : "No changes" };
}

/** Disconnect a Google account: its calendars leave Harbor (events made in Harbor stay, as
 *  Harbor-only events), its sign-in is revoked and forgotten. */
export async function disconnectGoogleAccount(accountId: string): Promise<SourceResult> {
  const { household, supabase } = await ctx();
  const account = await myAccount(supabase, household.id, accountId);
  if (!account) return { ok: false, error: "That Google account isn't connected anymore." };
  await supabase
    .from("calendar_sources")
    .update({ deleted_at: new Date().toISOString() })
    .eq("account_id", accountId)
    .is("deleted_at", null);
  try {
    const admin = createAdminClient();
    const { data: sec } = await admin.from("calendar_account_secrets").select("refresh_token, access_token").eq("account_id", accountId).maybeSingle();
    const token = sec?.refresh_token ?? sec?.access_token;
    if (token) await revokeToken(token);
    await admin.from("calendar_accounts").delete().eq("id", accountId).eq("household_id", household.id);
  } catch {
    await supabase.from("calendar_accounts").delete().eq("id", accountId).eq("household_id", household.id);
  }
  // A default calendar that just left goes back to Harbor.
  const settings = (household.settings ?? {}) as Record<string, unknown>;
  if (typeof settings.calendar_default === "string") {
    const still = await writableCalendars(supabase, household.id);
    if (!still.some((c) => c.id === settings.calendar_default)) {
      const next = { ...settings };
      delete next.calendar_default;
      await supabase.from("households").update({ settings: next as Json }).eq("id", household.id);
    }
  }
  touch();
  return { ok: true, message: `${account.email} disconnected` };
}

/** Where new events go: Harbor (null) or one of the family's writable Google calendars. */
export async function setNewEventCalendar(sourceId: string | null): Promise<SourceResult> {
  const { household, supabase } = await ctx();
  const writable = await writableCalendars(supabase, household.id);
  const pick = sourceId && writable.some((c) => c.id === sourceId) ? sourceId : null;
  const next: Record<string, unknown> = { ...((household.settings ?? {}) as Record<string, unknown>) };
  if (pick) next.calendar_default = pick;
  else delete next.calendar_default;
  const { error } = await supabase.from("households").update({ settings: next as Json }).eq("id", household.id);
  if (error) return { ok: false, error: "Couldn't save that." };
  touch();
  revalidatePath("/app", "layout");
  const name = writable.find((c) => c.id === pick)?.name;
  return { ok: true, message: name ? `New events go to ${name}` : "New events stay in Harbor" };
}
