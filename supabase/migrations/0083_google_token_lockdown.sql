-- Harbor 3 · P1 — Google Calendar tokens are server-only.
-- google_calendar's RLS let any member of the family (co-parents included) SELECT the row —
-- access, refresh and sync tokens included — straight from the API. The app now reads and
-- writes the tokens only with the service client (lib/google/sync.ts, the OAuth callback), so
-- signed-in users keep just the non-secret columns (connected email, last sync) for Settings.
-- Applied AFTER the code that uses the service client shipped (restrictive change).

revoke all on public.google_calendar from anon;
revoke select on public.google_calendar from authenticated;
grant select (household_id, calendar_id, connected_email, last_synced_at, created_at, updated_at)
  on public.google_calendar to authenticated;
