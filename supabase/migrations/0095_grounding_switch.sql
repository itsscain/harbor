-- Grounding as a switch: a grown-up flips it on and it lasts until they flip it off, so an
-- open-ended grounding has no end date (ends_on null). Timed groundings (with an end date) still
-- work. The wall reads groundings through to_jsonb(row), so nothing else changes here.

alter table public.groundings alter column ends_on drop not null;
