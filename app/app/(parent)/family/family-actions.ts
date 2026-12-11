"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { pickColor } from "@/lib/kiosk/colors";
import { guessStepIcon } from "@/lib/step-icon";
import { inviteCoParent } from "@/app/app/(parent)/hub-actions";

// Grown-ups: who can use the app (co-parents) and who shows up on the wall (people + their
// own routines — no stars for grown-ups). Every action RETURNS an honest result; deletes on
// the wall side are soft (Undo). Removing a co-parent is confirmed in the UI first.

export type FamilyResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

const ROLES = ["parent", "grandparent", "caregiver", "sibling"];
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
const touch = () => {
  revalidatePath("/app/family");
  revalidatePath("/app/children");
  revalidatePath("/app/settings");
};

// ── Who has the app ──────────────────────────────────────────────────────────
export async function inviteGrownUp(formData: FormData): Promise<FamilyResult> {
  const r = await inviteCoParent({}, formData);
  touch();
  return r.error ? { ok: false, error: r.error } : { ok: true, message: r.success ?? "Invite sent" };
}

export async function removeGrownUp(profileId: string): Promise<FamilyResult> {
  const { profile, household, supabase } = await ctx();
  if (household.owner_id !== profile.id) return { ok: false, error: "Only the family's owner can remove someone." };
  if (profileId === household.owner_id) return { ok: false, error: "The owner can't be removed." };
  const { error } = await supabase.from("household_members").delete().eq("household_id", household.id).eq("profile_id", profileId);
  if (error) return { ok: false, error: "Couldn't remove them. Try again." };
  touch();
  return { ok: true, message: "Removed — they no longer have access" };
}

// ── People on the wall ───────────────────────────────────────────────────────
export async function savePerson(id: string | null, formData: FormData): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const name = clip(formData.get("name"), 40);
  if (!name) return { ok: false, error: "What's their name?" };
  const role = clip(formData.get("role"), 20) ?? "parent";
  const fields = {
    name,
    // (No character for grown-ups: the wall shows their photo or their initials. A new person
    // gets the old default so older walls have something; an edit leaves what's there.)
    ...(clip(formData.get("avatar"), 8) ? { avatar: clip(formData.get("avatar"), 8) } : id ? {} : { avatar: "💙" }),
    role: ROLES.includes(role) ? role : "parent",
    ...(clip(formData.get("color"), 9) ? { color: clip(formData.get("color"), 9) } : {}),
  };
  if (id) {
    const { error } = await supabase.from("people").update(fields).eq("id", id).eq("household_id", household.id);
    if (error) return { ok: false, error: "Couldn't save that." };
    touch();
    return { ok: true, message: "Saved" };
  }
  const [{ data: last }, { data: kidColors }, { data: peopleColors }] = await Promise.all([
    supabase.from("people").select("sort_order").eq("household_id", household.id).order("sort_order", { ascending: false }).limit(1),
    supabase.from("children").select("color").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("people").select("color").eq("household_id", household.id).is("deleted_at", null),
  ]);
  const order = ((last?.[0]?.sort_order as number) ?? -1) + 1;
  // A new grown-up gets the first color nobody in the family has (Harbor 3: everyone is a color).
  const color = fields.color ?? pickColor([...(kidColors ?? []), ...(peopleColors ?? [])].map((r) => r.color));
  const { data, error } = await supabase
    .from("people")
    .insert({ ...fields, household_id: household.id, sort_order: order, color })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't add them. Try again." };
  touch();
  return { ok: true, id: data.id, message: `${name} is on the wall` };
}

/** A grown-up's photo (from MemberPhotoField). Only a photo stored in this person's own folder
 *  of our photo bucket is accepted. */
export async function savePersonPhoto(id: string, url: string | null): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  if (url) {
    const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
    if (!base || !url.startsWith(`${base}/storage/v1/object/public/child-photos/${id}/`)) {
      return { ok: false, error: "That photo didn't upload properly. Try again." };
    }
  }
  const { error } = await supabase.from("people").update({ photo_url: url }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save the photo." };
  touch();
  return { ok: true, message: url ? "Photo saved" : "Photo removed" };
}

/** "Larger, simpler screen": this grown-up's page on the wall gets bigger words and fewer things. */
export async function setPersonEasy(id: string, on: boolean): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const { data: row } = await supabase.from("people").select("settings").eq("id", id).eq("household_id", household.id).maybeSingle();
  if (!row) return { ok: false, error: "That person isn't on your wall." };
  const settings = { ...((row.settings as Record<string, unknown> | null) ?? {}), easy: on };
  const { error } = await supabase.from("people").update({ settings }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't update that." };
  touch();
  return { ok: true, message: on ? "Their screen is larger and simpler now" : "Back to the regular screen" };
}

/** "Tell us when a routine runs late": the grown-ups' phones hear when one of this person's
 *  timed routines passes its time with steps left (lib/late.ts; sent by the pulse). */
export async function setPersonLateAlert(id: string, on: boolean): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const { data: row } = await supabase.from("people").select("name, settings").eq("id", id).eq("household_id", household.id).maybeSingle();
  if (!row) return { ok: false, error: "That person isn't on your wall." };
  const settings = { ...((row.settings as Record<string, unknown> | null) ?? {}), lateAlert: on };
  const { error } = await supabase.from("people").update({ settings }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't update that." };
  touch();
  return { ok: true, message: on ? `You'll hear when ${row.name} runs late` : "No more late-routine notifications for them" };
}

/** "Press and hold to check off": on the wall this person's steps take a hold, not a tap
 *  (fx/HoldButton), so little hands can't tick them (lib/late.ts `holdToCheckOn`). */
export async function setPersonHold(id: string, on: boolean): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const { data: row } = await supabase.from("people").select("settings").eq("id", id).eq("household_id", household.id).maybeSingle();
  if (!row) return { ok: false, error: "That person isn't on your wall." };
  const settings = { ...((row.settings as Record<string, unknown> | null) ?? {}), holdToCheck: on };
  const { error } = await supabase.from("people").update({ settings }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't update that." };
  touch();
  return { ok: true, message: on ? "Their steps take a press and hold now" : "Back to a tap" };
}

/** "This is me" — link a wall profile to the signed-in grown-up (one per person per family). */
export async function setPersonIsMe(id: string, on: boolean): Promise<FamilyResult> {
  const { profile, household, supabase } = await ctx();
  if (on) {
    // Unlink whichever profile was "me" before — a login maps to one person.
    const { error: clearErr } = await supabase.from("people").update({ profile_id: null }).eq("household_id", household.id).eq("profile_id", profile.id);
    if (clearErr) return { ok: false, error: "Couldn't update that." };
  }
  const { error } = await supabase
    .from("people")
    .update({ profile_id: on ? profile.id : null })
    .eq("id", id)
    .eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't update that." };
  touch();
  return { ok: true, message: on ? "Linked to you" : "Unlinked" };
}

export async function deletePersonSoft(id: string): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("people").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove them." };
  touch();
  return { ok: true, message: "Removed from the wall" };
}

export async function restorePerson(id: string): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("people").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring them back." };
  touch();
  return { ok: true, message: "Back on the wall" };
}

// ── A grown-up's routine ─────────────────────────────────────────────────────
async function personOf(supabase: Awaited<ReturnType<typeof createClient>>, householdId: string, personId: string) {
  const { data } = await supabase.from("people").select("id").eq("id", personId).eq("household_id", householdId).is("deleted_at", null).maybeSingle();
  return data?.id ?? null;
}

export async function savePersonRoutine(id: string | null, personId: string, formData: FormData): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  if (!(await personOf(supabase, household.id, personId))) return { ok: false, error: "That person isn't on your wall." };
  const name = clip(formData.get("name"), 60);
  if (!name) return { ok: false, error: "Name the routine." };
  const withRaw = clip(formData.get("with_child_id"), 64);
  let with_child_id: string | null = null;
  if (withRaw) {
    const { data } = await supabase.from("children").select("id").eq("id", withRaw).eq("household_id", household.id).maybeSingle();
    with_child_id = data?.id ?? null;
  }
  const days = Array.from(new Set(formData.getAll("days").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))).sort();
  // A time of day is optional: with one, the wall rings softly when it starts and says what's late.
  const time = (key: string) => {
    const v = clip(formData.get(key), 5);
    return v && /^\d{2}:\d{2}$/.test(v) ? v : null;
  };
  const start_time = time("start_time");
  const end_time = start_time ? time("end_time") : null;
  if (start_time && end_time && end_time <= start_time) return { ok: false, error: "The end needs to be later than the start." };
  const fields = {
    name,
    start_time,
    end_time,
    together: !!with_child_id,
    with_child_id,
    days_of_week: days.length === 0 || days.length === 7 ? null : days,
    ...(id ? { active: formData.get("active") !== "" } : {}),
  };
  if (id) {
    const { error } = await supabase.from("routines").update(fields).eq("id", id).eq("person_id", personId);
    if (error) return { ok: false, error: "Couldn't save that." };
    touch();
    return { ok: true, message: "Routine saved" };
  }
  const { data: last } = await supabase.from("routines").select("sort_order").eq("person_id", personId).order("sort_order", { ascending: false }).limit(1);
  const { data, error } = await supabase
    .from("routines")
    .insert({ ...fields, person_id: personId, child_id: null, type: "schedule", sort_order: ((last?.[0]?.sort_order as number) ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't add that routine." };
  touch();
  return { ok: true, id: data.id, message: `${name} added` };
}

export async function deletePersonRoutineSoft(id: string): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("routines").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that routine." };
  touch();
  return { ok: true, message: "Routine removed" };
}

export async function restorePersonRoutine(id: string): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("routines").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Restored" };
}

export async function addPersonStepQuick(routineId: string, label: string, icon: string | null): Promise<FamilyResult> {
  const { household, supabase } = await ctx();
  const l = clip(label, 80);
  if (!l) return { ok: false, error: "Name the step." };
  const { data: r } = await supabase.from("routines").select("id").eq("id", routineId).eq("household_id", household.id).not("person_id", "is", null).maybeSingle();
  if (!r) return { ok: false, error: "That routine isn't available." };
  const { data: last } = await supabase.from("routine_steps").select("order_index").eq("routine_id", routineId).is("deleted_at", null).order("order_index", { ascending: false }).limit(1);
  const { data, error } = await supabase
    .from("routine_steps")
    .insert({ routine_id: routineId, label: l, icon: clip(icon, 8) ?? guessStepIcon(l), step_type: "task", reward_points: 0, order_index: ((last?.[0]?.order_index as number) ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't add that step." };
  touch();
  return { ok: true, id: data.id, message: `Added “${l}”` };
}

export async function deletePersonStepSoft(id: string): Promise<FamilyResult> {
  const { supabase } = await ctx();
  const { error } = await supabase.from("routine_steps").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't remove that step." };
  touch();
  return { ok: true, message: "Step removed" };
}

export async function restorePersonStep(id: string): Promise<FamilyResult> {
  const { supabase } = await ctx();
  const { error } = await supabase.from("routine_steps").update({ deleted_at: null }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Restored" };
}
