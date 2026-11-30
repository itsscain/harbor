-- Harbor 3 · P2b-2 cleanup — the one-account Google sync is gone (0087 moved Google onto
-- calendar_accounts / calendar_sources). Applied after the code that stopped using these shipped.
-- No household had connected Google when this ran (0 rows), so nothing is lost.

drop table if exists public.google_calendar;

drop index if exists public.events_google_event_id_idx;
alter table public.events drop column if exists google_event_id;
