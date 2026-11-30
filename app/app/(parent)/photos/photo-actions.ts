"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";

// Harbor 3 · P5 — family photos from the phone. The phone re-encodes each photo (a display copy
// and a thumbnail — which also drops EXIF/GPS) and uploads both into the family's own folder of the
// private family-photos bucket (storage RLS: <household>/…); these actions record and edit them.

export type PhotoResult = { ok: true; message?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ctx() {
  const profile = await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  return { profile, household, supabase: await createClient() };
}
function touch() {
  revalidatePath("/app/photos");
}

/** Record a photo the phone just uploaded (both files under <household>/<id>/). */
export async function addPhoto(p: { id: string; width: number; height: number; takenAt: string | null }): Promise<PhotoResult> {
  const { profile, household, supabase } = await ctx();
  if (!UUID.test(p.id)) return { ok: false, error: "That photo didn't upload right." };
  const base = `${household.id}/${p.id}`;
  const takenAt = p.takenAt && !Number.isNaN(Date.parse(p.takenAt)) ? new Date(p.takenAt).toISOString() : null;
  const { error } = await supabase.from("photos").insert({
    id: p.id,
    household_id: household.id,
    path_display: `${base}/display.webp`,
    path_thumb: `${base}/thumb.webp`,
    width: Number.isFinite(p.width) ? Math.round(p.width) : null,
    height: Number.isFinite(p.height) ? Math.round(p.height) : null,
    taken_at: takenAt,
    uploaded_by: profile.id,
  });
  if (error) return { ok: false, error: "Couldn't save that photo." };
  touch();
  return { ok: true };
}

export async function updatePhoto(id: string, patch: { caption?: string | null; showOnWall?: boolean; favorite?: boolean }): Promise<PhotoResult> {
  const { household, supabase } = await ctx();
  const row: { caption?: string | null; show_on_wall?: boolean; favorite?: boolean } = {};
  if (patch.caption !== undefined) row.caption = patch.caption?.trim().slice(0, 140) || null;
  if (patch.showOnWall !== undefined) row.show_on_wall = patch.showOnWall;
  if (patch.favorite !== undefined) row.favorite = patch.favorite;
  const { error } = await supabase.from("photos").update(row).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't save that." };
  touch();
  return { ok: true, message: "Saved" };
}

export async function deletePhoto(id: string): Promise<PhotoResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("photos").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't remove that photo." };
  touch();
  return { ok: true, message: "Photo removed" };
}

export async function restorePhoto(id: string): Promise<PhotoResult> {
  const { household, supabase } = await ctx();
  const { error } = await supabase.from("photos").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id);
  if (error) return { ok: false, error: "Couldn't bring it back." };
  touch();
  return { ok: true, message: "Back" };
}
