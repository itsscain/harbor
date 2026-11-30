"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { pickColor } from "@/lib/kiosk/colors";
import { normalizeFeedUrl } from "@/lib/calendar/ics";
import { syncIcsSource } from "@/lib/calendar/sources";

// Harbor 3 · P2b — subscribed calendars (iCloud, Outlook, school/team feeds). The link is stored
// only in calendar_secrets (service role); the family sees the calendar's name, color, who it's for
// and how it's doing. Every action RETURNS an honest result for the toast.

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
    await syncIcsSource(id, { force: true });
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
  if (src.kind !== "ics") return { ok: false, error: "That calendar syncs on its own." };
  const r = await syncIcsSource(id, { force: true });
  touch();
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, message: r.changed + r.removed > 0 ? `${src.name} updated` : `${src.name} is up to date` };
}
