import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { tzFromSettings } from "@/lib/tz";
import type { Json } from "@/lib/database.types";
import { GoogleAuthError, GoogleHttpError, accountToken, calPath, gcal, httpError, type Admin } from "./api";
import { googleToRows, type Cancel, type GEvent, type IngestRow } from "./map";
import { pushPending } from "./push";

// Harbor 3 · P2b-2 — keeping one Google calendar in step with Harbor. Each pass: send the
// family's pending changes first, then read what changed in Google (a sync token makes that an
// incremental read; a full read happens on first connect, when Google expires the token, and
// once a day to heal any drift) and hand it to calendar_ingest in chunks. Repeating events come
// as series + single-date changes (singleEvents=false), exactly how Harbor stores them.

const BASE_MS = 15 * 60_000;
const MAX_BACKOFF_MS = 6 * 3_600_000;
const FULL_EVERY_MS = 24 * 3_600_000;
const CHUNK = 400;

export type SyncOutcome = { ok: true; changed: number; removed: number } | { ok: false; error: string };

type Listing = { items: GEvent[]; nextSyncToken: string | null; timeZone: string | null };

/** All events of a calendar (full) or what changed since `syncToken`. "expired" = start over. */
async function listEvents(token: string, calendarId: string, syncToken: string | null): Promise<Listing | "expired"> {
  const items: GEvent[] = [];
  let pageToken: string | undefined;
  let nextSyncToken: string | null = null;
  let timeZone: string | null = null;
  for (let page = 0; page < 20; page++) {
    const p = new URLSearchParams({ maxResults: "2500", singleEvents: "false" });
    if (syncToken) p.set("syncToken", syncToken);
    else p.set("timeMin", new Date(Date.now() - 30 * 86_400_000).toISOString());
    if (pageToken) p.set("pageToken", pageToken);
    const res = await gcal(token, `${calPath(calendarId)}?${p}`);
    if (res.status === 410) return "expired";
    if (!res.ok) throw await httpError(res);
    const d = (await res.json()) as { items?: GEvent[]; nextPageToken?: string; nextSyncToken?: string; timeZone?: string };
    items.push(...(d.items ?? []));
    timeZone = timeZone ?? d.timeZone ?? null;
    nextSyncToken = d.nextSyncToken ?? nextSyncToken;
    pageToken = d.nextPageToken;
    if (!pageToken) break;
  }
  return { items, nextSyncToken, timeZone };
}

function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function ingest(admin: Admin, sourceId: string, rows: IngestRow[], cancels: Cancel[]): Promise<{ changed: number; removed: number }> {
  let changed = 0;
  let removed = 0;
  const calls: { rows: IngestRow[]; cancels: Cancel[] }[] = [
    ...chunks(rows, CHUNK).map((r) => ({ rows: r, cancels: [] as Cancel[] })),
    ...chunks(cancels, CHUNK).map((c) => ({ rows: [] as IngestRow[], cancels: c })),
  ];
  if (!calls.length) calls.push({ rows: [], cancels: [] }); // still stamps "synced just now"
  for (const c of calls) {
    const { data, error } = await admin.rpc("calendar_ingest", {
      p_source: sourceId,
      p_rows: c.rows as unknown as Json,
      p_full: false,
      p_cancel: c.cancels as unknown as Json,
    });
    if (error) throw new Error(`ingest: ${error.message}`);
    const r = (data ?? {}) as { changed?: number; removed?: number };
    changed += r.changed ?? 0;
    removed += r.removed ?? 0;
  }
  return { changed, removed };
}

/** What Harbor holds for this calendar that Google's full listing no longer has. */
async function missingSince(admin: Admin, sourceId: string, seen: Set<string>): Promise<Cancel[]> {
  const out: Cancel[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data } = await admin
      .from("events")
      .select("external_uid")
      .eq("source_id", sourceId)
      .is("deleted_at", null)
      .is("push_state", null)
      .not("external_uid", "is", null)
      .order("id")
      .range(from, from + 999);
    for (const r of data ?? []) if (r.external_uid && !seen.has(r.external_uid)) out.push({ uid: r.external_uid });
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function setHealth(admin: Admin, sourceId: string, health: "error" | "auth_needed", lastError: string) {
  // Only write when it changes — every write to a source nudges the walls.
  const { data } = await admin.from("calendar_sources").select("health, last_error").eq("id", sourceId).maybeSingle();
  if (data && data.health === health && data.last_error === lastError) return;
  await admin.from("calendar_sources").update({ health, last_error: lastError }).eq("id", sourceId);
}

/** Sync one Google calendar now (push pending changes, then pull). */
export async function syncGoogleSource(sourceId: string, opts: { admin?: Admin; full?: boolean } = {}): Promise<SyncOutcome> {
  const admin = opts.admin ?? createAdminClient();
  const { data: src } = await admin
    .from("calendar_sources")
    .select("id, household_id, kind, deleted_at, account_id, external_id")
    .eq("id", sourceId)
    .maybeSingle();
  if (!src || src.deleted_at || src.kind !== "google" || !src.account_id || !src.external_id) {
    return { ok: false, error: "That calendar isn't connected anymore." };
  }
  const [{ data: sec }, { data: hh }] = await Promise.all([
    admin.from("calendar_secrets").select("sync_token, full_synced_at, fail_count").eq("source_id", sourceId).maybeSingle(),
    admin.from("households").select("settings").eq("id", src.household_id).maybeSingle(),
  ]);
  const tz = tzFromSettings((hh?.settings ?? null) as Record<string, unknown> | null);
  const next = (ms: number) => new Date(Date.now() + ms).toISOString();

  try {
    const token = await accountToken(admin, src.account_id);
    // The family's own changes go first, so Google's answer already includes them.
    await pushPending(admin, { sourceIds: [sourceId], budgetMs: 15_000 }).catch(() => undefined);

    let full = !!opts.full || !sec?.sync_token || !sec.full_synced_at || Date.now() - Date.parse(sec.full_synced_at) > FULL_EVERY_MS;
    let listing = await listEvents(token, src.external_id, full ? null : (sec?.sync_token ?? null));
    if (listing === "expired") {
      full = true;
      listing = await listEvents(token, src.external_id, null);
      if (listing === "expired") throw new GoogleHttpError(503, "sync_restart");
    }
    const { rows, cancels, seen } = googleToRows(listing.items, { familyTz: tz, calendarTz: listing.timeZone, full });
    const gone = full ? await missingSince(admin, sourceId, new Set(seen)) : [];
    const r = await ingest(admin, sourceId, rows, [...cancels, ...gone]);

    const nowIso = new Date().toISOString();
    await admin
      .from("calendar_secrets")
      .upsert({
        source_id: sourceId,
        sync_token: listing.nextSyncToken ?? sec?.sync_token ?? null,
        full_synced_at: full ? nowIso : (sec?.full_synced_at ?? null),
        fail_count: 0,
        next_attempt_at: next(BASE_MS),
        lease_until: null,
        updated_at: nowIso,
      });
    return { ok: true, changed: r.changed, removed: r.removed };
  } catch (e) {
    const fails = (sec?.fail_count ?? 0) + 1;
    let hint = "Couldn't reach Google — we'll keep trying.";
    let wait = Math.min(MAX_BACKOFF_MS, BASE_MS * 2 ** Math.min(fails - 1, 5));
    if (e instanceof GoogleAuthError) {
      hint = "Sign in to Google again to keep this calendar up to date.";
      wait = MAX_BACKOFF_MS; // nothing changes until someone signs in (that resets this)
      await setHealth(admin, sourceId, "auth_needed", hint);
    } else {
      if (e instanceof GoogleHttpError && (e.status === 404 || (e.status === 403 && !e.transient))) {
        hint = "This calendar isn't shared with that Google account anymore.";
      }
      await setHealth(admin, sourceId, "error", hint);
    }
    await admin
      .from("calendar_secrets")
      .upsert({ source_id: sourceId, fail_count: fails, next_attempt_at: next(wait), lease_until: null, updated_at: new Date().toISOString() });
    return { ok: false, error: hint };
  }
}
