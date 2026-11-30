import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyHousehold } from "@/lib/household";
import { exchangeCodeForTokens, fetchGoogleEmail } from "@/lib/google/oauth";

// Google redirects here with ?code&state. Verify CSRF, exchange for tokens, store them
// server-side (calendar_account_secrets — never a browser, never the wall), then send the parent
// to Calendars to pick which of that account's calendars to bring in. Signing in again with an
// account the family already connected just refreshes it (its calendars carry on).
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const back = (status: string, account?: string) =>
    NextResponse.redirect(new URL(`/app/calendars?google=${status}${account ? `&account=${account}` : ""}`, origin));

  // The parent declined the consent screen.
  if (url.searchParams.get("error") === "access_denied") return back("denied");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const saved = jar.get("g_oauth_state")?.value;
  jar.delete("g_oauth_state");
  if (!code || !state || !saved || state !== saved) return back("error");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  const household = await getMyHousehold();
  if (!household) return back("error");

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return back("unconfigured");
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    const email = (await fetchGoogleEmail(tokens.access_token))?.toLowerCase();
    if (!email) return back("error");
    const expiry = new Date(Date.now() + (tokens.expires_in ?? 3600) * 1000).toISOString();

    const { data: account, error } = await admin
      .from("calendar_accounts")
      .upsert(
        { household_id: household.id, provider: "google", email, health: "ok", last_error: null, connected_by: user.id },
        { onConflict: "household_id,provider,email" },
      )
      .select("id")
      .single();
    if (error || !account) return back("error");

    // Google only returns a refresh token on consent — never clobber a stored one with nothing.
    const { error: secErr } = await admin.from("calendar_account_secrets").upsert(
      {
        account_id: account.id,
        access_token: tokens.access_token,
        token_expiry: expiry,
        scope: tokens.scope ?? null,
        ...(tokens.refresh_token ? { refresh_token: tokens.refresh_token } : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "account_id" },
    );
    if (secErr) return back("error");

    // A reconnect revives the account's calendars: due now, healthy until proven otherwise.
    const { data: sources } = await admin
      .from("calendar_sources")
      .select("id")
      .eq("account_id", account.id)
      .is("deleted_at", null);
    const ids = (sources ?? []).map((s) => s.id);
    if (ids.length) {
      await admin.from("calendar_sources").update({ health: "pending", last_error: null }).in("id", ids).eq("health", "auth_needed");
      await admin.from("calendar_secrets").update({ next_attempt_at: null, fail_count: 0, lease_until: null }).in("source_id", ids);
    }
    return back("connected", account.id);
  } catch {
    return back("error");
  }
}
