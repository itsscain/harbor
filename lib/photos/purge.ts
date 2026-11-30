import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const BUCKET = "family-photos";

/**
 * Removed photos really go (Harbor 3 · P5, migration 0093). The database finds what's due — the
 * files of photos removed 30+ days ago, and files that never got a photo row (an upload that
 * stopped halfway, a deleted family) a day on — and never offers a file a live photo points at.
 * Files can only be deleted through the Storage API, so they go here; then the removed photos'
 * rows are finished off (muted: they left every wall long ago). Idempotent and safe to repeat —
 * anything that fails is simply found again next time.
 */
export async function purgeRemovedPhotos(admin: SupabaseClient<Database>, limit = 200): Promise<{ files: number; rows: number }> {
  const { data, error } = await admin.rpc("photo_purge_candidates", { p_limit: limit });
  if (error) throw new Error(`photo purge: ${error.message}`);
  const names = [...new Set((data ?? []).map((r) => r.name).filter(Boolean))];
  let files = 0;
  if (names.length) {
    const { data: removed, error: rmError } = await admin.storage.from(BUCKET).remove(names);
    if (rmError) throw new Error(`photo purge: ${rmError.message}`);
    files = removed?.length ?? 0;
  }
  const { data: rows, error: finError } = await admin.rpc("photo_purge_finish", { p_limit: 500 });
  if (finError) throw new Error(`photo purge: ${finError.message}`);
  return { files, rows: rows ?? 0 };
}
