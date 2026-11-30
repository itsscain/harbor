import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshAccessToken } from "./oauth";

// Harbor 3 · P2b-2 — the Google Calendar API, server-side only. Tokens live in
// calendar_account_secrets (no browser can read them); an account whose refresh is refused is
// marked "auth_needed" — its calendars keep their events and the family is asked to sign in
// again (nothing is wiped, unlike the old sync).

export type Admin = ReturnType<typeof createAdminClient>;

const BASE = "https://www.googleapis.com/calendar/v3";

/** The family has to sign in to Google again. */
export class GoogleAuthError extends Error {}

/** Google answered with an error status. `transient` = worth trying again later. */
export class GoogleHttpError extends Error {
  constructor(
    public status: number,
    public reason: string | null,
  ) {
    super(`Google ${status}${reason ? ` ${reason}` : ""}`);
  }
  get transient(): boolean {
    return this.status >= 500 || this.status === 429 || (this.status === 403 && /rate|quota/i.test(this.reason ?? ""));
  }
}

export async function httpError(res: Response): Promise<GoogleHttpError> {
  const body = (await res.json().catch(() => null)) as { error?: { errors?: { reason?: string }[]; status?: string } } | null;
  return new GoogleHttpError(res.status, body?.error?.errors?.[0]?.reason ?? body?.error?.status ?? null);
}

export async function markAuthNeeded(admin: Admin, accountId: string, message: string): Promise<void> {
  await admin.from("calendar_accounts").update({ health: "auth_needed", last_error: message }).eq("id", accountId).neq("health", "auth_needed");
  await admin
    .from("calendar_sources")
    .update({ health: "auth_needed", last_error: message })
    .eq("account_id", accountId)
    .is("deleted_at", null)
    .neq("health", "auth_needed");
}

/** A working access token for a connected account — refreshed (and saved) shortly before it
 *  expires. Throws GoogleAuthError when Google refuses (revoked / expired consent). */
export async function accountToken(admin: Admin, accountId: string): Promise<string> {
  const { data: sec } = await admin
    .from("calendar_account_secrets")
    .select("access_token, refresh_token, token_expiry")
    .eq("account_id", accountId)
    .maybeSingle();
  if (!sec) throw new GoogleAuthError("not_connected");
  if (sec.access_token && sec.token_expiry && Date.parse(sec.token_expiry) > Date.now() + 90_000) return sec.access_token;
  if (!sec.refresh_token) {
    await markAuthNeeded(admin, accountId, "Sign in to Google again to keep this calendar up to date.");
    throw new GoogleAuthError("no_refresh_token");
  }
  let t: Awaited<ReturnType<typeof refreshAccessToken>>;
  try {
    t = await refreshAccessToken(sec.refresh_token);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/invalid_grant|unauthorized_client|\((400|401)\b/.test(msg)) {
      await markAuthNeeded(admin, accountId, "Sign in to Google again to keep this calendar up to date.");
      throw new GoogleAuthError("refresh_refused");
    }
    throw e; // a network hiccup — try again next pass
  }
  await admin
    .from("calendar_account_secrets")
    .update({
      access_token: t.access_token,
      token_expiry: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString(),
      ...(t.refresh_token ? { refresh_token: t.refresh_token } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("account_id", accountId);
  return t.access_token;
}

/** One Calendar API request (15 s timeout). A 401 here means the token was revoked. */
export async function gcal(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${BASE}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
    signal: init.signal ?? AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (res.status === 401) throw new GoogleAuthError("unauthorized");
  return res;
}

export const calPath = (calendarId: string) => `calendars/${encodeURIComponent(calendarId)}/events`;

export type GCalendar = {
  id: string;
  summary?: string;
  summaryOverride?: string;
  backgroundColor?: string;
  accessRole?: string;
  primary?: boolean;
  timeZone?: string;
  hidden?: boolean;
};

/** The account's calendars that show event details (free/busy-only ones are left out). */
export async function listCalendars(token: string): Promise<GCalendar[]> {
  const out: GCalendar[] = [];
  let pageToken: string | undefined;
  for (let i = 0; i < 10; i++) {
    const p = new URLSearchParams({ minAccessRole: "reader", maxResults: "250" });
    if (pageToken) p.set("pageToken", pageToken);
    const res = await gcal(token, `users/me/calendarList?${p}`);
    if (!res.ok) throw await httpError(res);
    const d = (await res.json()) as { items?: GCalendar[]; nextPageToken?: string };
    out.push(...(d.items ?? []));
    pageToken = d.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

export const canWrite = (c: GCalendar) => c.accessRole === "owner" || c.accessRole === "writer";
