import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { dayKeyInTz, tzFromSettings, wallTimeToUtcMs } from "@/lib/tz";
import { dayNumOfKey, keyOfDay } from "@/lib/calendar/rrule";
import type { Json } from "@/lib/database.types";
import { GoogleAuthError, GoogleHttpError, accountToken, calPath, gcal, httpError, markAuthNeeded, type Admin } from "./api";
import { diffForGoogle, harborToGoogle, isIana, type GEvent, type GoogleBody, type PushRow } from "./map";

// Harbor 3 · P2b-2 — family changes → Google. An edit of an event that lives in a writable Google
// calendar is marked `push_state = 'pending'` by a DB trigger (whoever wrote it); this sends the
// pending ones: new → insert (carrying Harbor's id, so a reconnect relinks instead of copying),
// changed → read Google's copy and PATCH only what differs (If-Match, one retry on a race),
// deleted → delete. Anything that can't go now stays pending for the next pass (the cron runs
// every 15 minutes); a permanent refusal hands the event back to Google's version.

type Row = PushRow & {
  household_id: string;
  source_id: string;
  external_uid: string | null;
  remote_etag: string | null;
  deleted_at: string | null;
  recurrence_date: string | null;
  calendar_sources: { kind: string; read_only: boolean; deleted_at: string | null; account_id: string | null; external_id: string | null };
};
type Result = { id: string; uid?: string; etag?: string; clear_link?: boolean; keep_pending?: boolean };

const COLS =
  "id, household_id, source_id, external_uid, remote_etag, deleted_at, title, notes, location, starts_at, ends_at, all_day, rrule, exdates, tzid, is_private, origin, recurrence_parent_id, recurrence_date, calendar_sources!inner(kind, read_only, deleted_at, account_id, external_id)";

async function getEvent(token: string, cal: string, uid: string): Promise<GEvent | null> {
  const res = await gcal(token, `${calPath(cal)}/${encodeURIComponent(uid)}`);
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw await httpError(res);
  return (await res.json()) as GEvent;
}

/** PATCH only what differs. Returns null when the event is gone from Google. */
async function patchExisting(token: string, cal: string, uid: string, want: GoogleBody, tz: string): Promise<{ uid: string; etag?: string } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const have = await getEvent(token, cal, uid);
    if (!have) return null;
    const diff = diffForGoogle(want, have, tz);
    if (!Object.keys(diff).length) return { uid, etag: have.etag };
    const res = await gcal(token, `${calPath(cal)}/${encodeURIComponent(uid)}`, {
      method: "PATCH",
      body: JSON.stringify(diff),
      headers: have.etag ? { "if-match": have.etag } : {},
    });
    if (res.status === 412) continue; // changed in Google between our read and write — read again
    if (res.status === 404 || res.status === 410) return null;
    if (!res.ok) throw await httpError(res);
    const done = (await res.json()) as GEvent;
    return { uid, etag: done.etag };
  }
  throw new GoogleHttpError(503, "conflict_retry");
}

async function insertNew(token: string, cal: string, row: Row, want: GoogleBody): Promise<{ uid: string; etag?: string }> {
  const body: GoogleBody = { ...want, extendedProperties: { private: { harborId: row.id } } };
  if (!body.recurrence?.length) delete body.recurrence;
  const res = await gcal(token, calPath(cal), { method: "POST", body: JSON.stringify(body) });
  if (!res.ok) throw await httpError(res);
  const created = (await res.json()) as GEvent;
  return { uid: created.id, etag: created.etag };
}

/** The Google instance of a series on one date (to change just that date there). */
async function findInstance(token: string, cal: string, seriesUid: string, dateKey: string, zone: string): Promise<GEvent | null> {
  const from = wallTimeToUtcMs(`${keyOfDay(dayNumOfKey(dateKey) - 1)}T00:00`, zone);
  const to = wallTimeToUtcMs(`${keyOfDay(dayNumOfKey(dateKey) + 2)}T00:00`, zone);
  const p = new URLSearchParams({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), showDeleted: "true", maxResults: "20" });
  const res = await gcal(token, `${calPath(cal)}/${encodeURIComponent(seriesUid)}/instances?${p}`);
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw await httpError(res);
  const d = (await res.json()) as { items?: GEvent[] };
  return (
    (d.items ?? []).find((i) => {
      const o = i.originalStartTime;
      if (o?.date) return o.date === dateKey;
      return o?.dateTime ? dayKeyInTz(Date.parse(o.dateTime), isIana(o.timeZone) ? o.timeZone! : zone) === dateKey : false;
    }) ?? null
  );
}

async function pushOne(token: string, row: Row, parent: { external_uid: string | null; tzid: string | null; all_day: boolean } | null, tz: string): Promise<Result> {
  const cal = row.calendar_sources.external_id!;
  if (row.deleted_at) {
    if (row.external_uid) {
      const res = await gcal(token, `${calPath(cal)}/${encodeURIComponent(row.external_uid)}`, { method: "DELETE" });
      if (!(res.ok || res.status === 404 || res.status === 410)) throw await httpError(res);
    }
    return { id: row.id }; // link kept: an Undo restores the same Google event
  }

  const want = harborToGoogle(row, tz);
  if (row.recurrence_parent_id) {
    if (!parent?.external_uid) return { id: row.id, keep_pending: true }; // its series isn't in Google yet
    let uid = row.external_uid;
    if (!uid && row.recurrence_date) {
      const zone = parent.all_day ? tz : isIana(parent.tzid) ? parent.tzid! : tz;
      uid = (await findInstance(token, cal, parent.external_uid, row.recurrence_date, zone))?.id ?? null;
    }
    if (!uid) return { id: row.id }; // Google's series has no such date — this one stays Harbor's
    const done = await patchExisting(token, cal, uid, want, tz);
    return done ? { id: row.id, uid: done.uid, etag: done.etag } : { id: row.id, clear_link: true };
  }

  if (row.external_uid) {
    const done = await patchExisting(token, cal, row.external_uid, want, tz);
    if (done) return { id: row.id, uid: done.uid, etag: done.etag };
    // Deleted in Google meanwhile — the family's edit wins: put it back as a new event.
  }
  const created = await insertNew(token, cal, row, want);
  return { id: row.id, uid: created.uid, etag: created.etag };
}

/**
 * Send pending changes to Google. Scope with householdId / sourceIds / eventIds; stops starting
 * new work after `budgetMs`. Series go before their single-date changes.
 */
export async function pushPending(
  admin: Admin,
  opts: { householdId?: string; sourceIds?: string[]; eventIds?: string[]; budgetMs?: number; limit?: number } = {},
): Promise<{ pushed: number; waiting: number; failed: number }> {
  const started = Date.now();
  const budget = opts.budgetMs ?? 20_000;
  let q = admin
    .from("events")
    .select(COLS)
    .eq("push_state", "pending")
    .eq("calendar_sources.kind", "google")
    .eq("calendar_sources.read_only", false)
    .is("calendar_sources.deleted_at", null)
    .order("recurrence_parent_id", { ascending: true, nullsFirst: true })
    .order("updated_at", { ascending: true })
    .limit(opts.limit ?? 60);
  if (opts.householdId) q = q.eq("household_id", opts.householdId);
  if (opts.sourceIds?.length) q = q.in("source_id", opts.sourceIds);
  if (opts.eventIds?.length) q = q.in("id", opts.eventIds);
  const { data } = await q;
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.length) return { pushed: 0, waiting: 0, failed: 0 };

  // Families' zones, and the Google link of each single date's series.
  const households = [...new Set(rows.map((r) => r.household_id))];
  const { data: hhs } = await admin.from("households").select("id, settings").in("id", households);
  const tzOf = new Map((hhs ?? []).map((h) => [h.id, tzFromSettings((h.settings ?? null) as Record<string, unknown> | null)]));
  const parentIds = [...new Set(rows.filter((r) => r.recurrence_parent_id).map((r) => r.recurrence_parent_id!))];
  const parents = new Map<string, { external_uid: string | null; tzid: string | null; all_day: boolean }>();
  if (parentIds.length) {
    const { data: ps } = await admin.from("events").select("id, external_uid, tzid, all_day").in("id", parentIds);
    for (const p of ps ?? []) parents.set(p.id, p);
  }

  const results = new Map<string, Result[]>();
  const tokens = new Map<string, string | null>();
  let pushed = 0;
  let waiting = 0;
  let failed = 0;
  for (const row of rows) {
    if (Date.now() - started > budget) break;
    const accountId = row.calendar_sources.account_id;
    if (!accountId || !row.calendar_sources.external_id) continue;
    if (!tokens.has(accountId)) {
      try {
        tokens.set(accountId, await accountToken(admin, accountId));
      } catch {
        tokens.set(accountId, null); // sign-in needed or a hiccup — these stay pending
      }
    }
    const token = tokens.get(accountId);
    if (!token) {
      waiting++;
      continue;
    }
    // A series that just went to Google this pass: its single dates can follow right away.
    const parent = row.recurrence_parent_id ? (parents.get(row.recurrence_parent_id) ?? null) : null;
    let res: Result;
    try {
      res = await pushOne(token, row, parent, tzOf.get(row.household_id) ?? "America/New_York");
      if (res.keep_pending) waiting++;
      else pushed++;
    } catch (e) {
      if (e instanceof GoogleAuthError) {
        await markAuthNeeded(admin, accountId, "Sign in to Google again to keep this calendar up to date.");
        tokens.set(accountId, null);
        res = { id: row.id, keep_pending: true };
        waiting++;
      } else if (e instanceof GoogleHttpError && !e.transient) {
        // Google won't take it (no write access any more, a rule it rejects…): its version wins.
        res = { id: row.id };
        failed++;
      } else {
        res = { id: row.id, keep_pending: true };
        waiting++;
      }
    }
    // Keep the new link handy for this series' single dates later in the same pass.
    if (!row.recurrence_parent_id && res.uid) parents.set(row.id, { external_uid: res.uid, tzid: row.tzid, all_day: row.all_day });
    const list = results.get(row.household_id) ?? [];
    list.push(res);
    results.set(row.household_id, list);
  }
  for (const [household, list] of results) {
    await admin.rpc("calendar_push_results", { p_household: household, p_results: list as unknown as Json });
  }
  return { pushed, waiting, failed };
}

/** Best-effort: right after a family edit, send it (the cron catches anything left). */
export async function pushHousehold(householdId: string, budgetMs = 8_000): Promise<void> {
  try {
    await pushPending(createAdminClient(), { householdId, budgetMs });
  } catch {
    /* calendar sync never blocks a family edit */
  }
}

/** Delete an event from a Google calendar (used when an event moves to another calendar). */
export async function deleteRemote(admin: Admin, sourceId: string, uid: string): Promise<void> {
  const { data: src } = await admin.from("calendar_sources").select("account_id, external_id, kind").eq("id", sourceId).maybeSingle();
  if (!src || src.kind !== "google" || !src.account_id || !src.external_id) return;
  const token = await accountToken(admin, src.account_id);
  const res = await gcal(token, `${calPath(src.external_id)}/${encodeURIComponent(uid)}`, { method: "DELETE" });
  if (!(res.ok || res.status === 404 || res.status === 410)) throw await httpError(res);
}
