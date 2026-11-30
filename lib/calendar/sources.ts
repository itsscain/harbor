import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { tzFromSettings } from "@/lib/tz";
import { FeedError, contentHash, fetchFeed, parseFeed } from "./ics";
import type { Json } from "@/lib/database.types";
import { syncGoogleSource } from "@/lib/google/sync";
import { pushPending } from "@/lib/google/push";

// Harbor 3 · P2b — keeping subscribed calendars fresh. One source at a time: conditional fetch →
// parse → calendar_ingest (a muted bulk upsert that nudges the walls once, only when something
// changed). Failures back off (15 min doubling to 6 h) and show on the source's health. Runs with
// the service client: the feed link lives in calendar_secrets, which no browser can read.

type Admin = ReturnType<typeof createAdminClient>;

const BASE_MS = 15 * 60_000;
const MAX_BACKOFF_MS = 6 * 3_600_000;

export type SyncOutcome = { ok: true; changed: number; removed: number; unchanged?: boolean } | { ok: false; error: string };

async function setHealth(admin: Admin, sourceId: string, health: "ok" | "error", lastError: string | null) {
  // Only write when it changes — every write to a source nudges the walls.
  const { data } = await admin.from("calendar_sources").select("health, last_error").eq("id", sourceId).maybeSingle();
  if (data && data.health === health && (data.last_error ?? null) === lastError) return;
  await admin.from("calendar_sources").update({ health, last_error: lastError }).eq("id", sourceId);
}

/** Sync one subscribed (ICS) calendar now. */
export async function syncIcsSource(sourceId: string, opts: { admin?: Admin; force?: boolean } = {}): Promise<SyncOutcome> {
  const admin = opts.admin ?? createAdminClient();
  const { data: src } = await admin
    .from("calendar_sources")
    .select("id, household_id, kind, deleted_at")
    .eq("id", sourceId)
    .maybeSingle();
  if (!src || src.deleted_at || src.kind !== "ics") return { ok: false, error: "That calendar isn't there anymore." };
  const [{ data: sec }, { data: hh }] = await Promise.all([
    admin.from("calendar_secrets").select("url, etag, last_modified, content_hash, fail_count").eq("source_id", sourceId).maybeSingle(),
    admin.from("households").select("settings").eq("id", src.household_id).maybeSingle(),
  ]);
  if (!sec?.url) return { ok: false, error: "That calendar has no link." };
  const tz = tzFromSettings((hh?.settings ?? null) as Record<string, unknown> | null);
  const next = (ms: number) => new Date(Date.now() + ms).toISOString();

  try {
    const fetched = await fetchFeed(sec.url, opts.force ? {} : { etag: sec.etag, lastModified: sec.last_modified });
    if (fetched.status === "not_modified") {
      await admin.from("calendar_secrets").update({ fail_count: 0, next_attempt_at: next(BASE_MS), lease_until: null, updated_at: new Date().toISOString() }).eq("source_id", sourceId);
      await setHealth(admin, sourceId, "ok", null);
      return { ok: true, changed: 0, removed: 0, unchanged: true };
    }
    const hash = contentHash(fetched.text);
    if (!opts.force && hash === sec.content_hash) {
      await admin
        .from("calendar_secrets")
        .update({ etag: fetched.etag, last_modified: fetched.lastModified, fail_count: 0, next_attempt_at: next(BASE_MS), lease_until: null, updated_at: new Date().toISOString() })
        .eq("source_id", sourceId);
      await setHealth(admin, sourceId, "ok", null);
      return { ok: true, changed: 0, removed: 0, unchanged: true };
    }
    const rows = parseFeed(fetched.text, tz);
    const { data, error } = await admin.rpc("calendar_ingest", { p_source: sourceId, p_rows: rows as unknown as Json, p_full: true });
    if (error) throw new FeedError("ingest", "Couldn't save that calendar's events — we'll try again.");
    await admin
      .from("calendar_secrets")
      .update({
        etag: fetched.etag,
        last_modified: fetched.lastModified,
        content_hash: hash,
        fail_count: 0,
        next_attempt_at: next(BASE_MS),
        lease_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq("source_id", sourceId);
    const res = (data ?? {}) as { changed?: number; removed?: number };
    return { ok: true, changed: res.changed ?? 0, removed: res.removed ?? 0 };
  } catch (e) {
    const hint = e instanceof FeedError ? e.hint : "Couldn't update that calendar — we'll keep trying.";
    const fails = (sec.fail_count ?? 0) + 1;
    await admin
      .from("calendar_secrets")
      .update({ fail_count: fails, next_attempt_at: next(Math.min(MAX_BACKOFF_MS, BASE_MS * 2 ** Math.min(fails - 1, 5))), lease_until: null, updated_at: new Date().toISOString() })
      .eq("source_id", sourceId);
    await setHealth(admin, sourceId, "error", hint);
    return { ok: false, error: hint };
  }
}

/** The background pass: changes still on their way to Google, then every calendar that's due
 *  (subscriptions and Google), a few at a time, within a time budget. Each source is leased first
 *  so two passes never fetch the same one; a Google calendar waiting for a sign-in is skipped. */
export async function syncDueSources(budgetMs = 45_000): Promise<{ synced: number; failed: number; changed: number }> {
  const admin = createAdminClient();
  const started = Date.now();
  const nowIso = new Date().toISOString();
  try {
    await pushPending(admin, { budgetMs: Math.min(12_000, budgetMs / 3), limit: 100 });
  } catch {
    /* the next pass tries again */
  }
  const { data: due } = await admin
    .from("calendar_secrets")
    .select("source_id, next_attempt_at, lease_until, calendar_sources!inner(kind, deleted_at, health)")
    .is("calendar_sources.deleted_at", null)
    .neq("calendar_sources.health", "auth_needed")
    .or(`next_attempt_at.is.null,next_attempt_at.lte.${nowIso}`)
    .or(`lease_until.is.null,lease_until.lt.${nowIso}`)
    .limit(40);
  const kindOf = new Map((due ?? []).map((d) => [d.source_id, (d.calendar_sources as unknown as { kind: string }).kind]));
  const ids = (due ?? []).map((d) => d.source_id);
  let synced = 0;
  let failed = 0;
  let changed = 0;
  const queue = [...ids];
  const worker = async () => {
    while (queue.length && Date.now() - started < budgetMs) {
      const id = queue.shift()!;
      // Lease it (skip if another pass got there first).
      const { data: leased } = await admin
        .from("calendar_secrets")
        .update({ lease_until: new Date(Date.now() + 3 * 60_000).toISOString() })
        .eq("source_id", id)
        .or(`lease_until.is.null,lease_until.lt.${new Date().toISOString()}`)
        .select("source_id");
      if (!leased?.length) continue;
      const r = kindOf.get(id) === "google" ? await syncGoogleSource(id, { admin }) : await syncIcsSource(id, { admin });
      if (r.ok) {
        synced++;
        changed += r.changed + r.removed;
      } else failed++;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { synced, failed, changed };
}
