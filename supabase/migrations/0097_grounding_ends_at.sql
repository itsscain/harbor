-- 0097 · A grounding can end at a set moment.
--
-- Until now a grounding ended one of two ways: a grown-up switched it off (the Ground switch,
-- `ends_on` null), or it ran to the end of a day (`ends_on`, for groundings counted in days).
-- The switch can now carry the time a grown-up picked ("until 6:00 PM", "until Saturday at
-- 8:00 AM"): `ends_at`. The wall shows the kid when it ends and how long that is from now, and
-- stops treating them as grounded the minute it passes (lib/kiosk/grounding.ts — the wall and
-- the phone read the same rule). The pulse then marks the row ended.
--
-- Additive: `kiosk_snapshot` sends groundings with to_jsonb(g), so walls get the column with no
-- change to the function; an older wall ignores it and is told when the row is marked ended.

alter table public.groundings add column if not exists ends_at timestamptz;

comment on column public.groundings.ends_at is
  'The moment this grounding ends, when a grown-up set one on the Ground switch. Null = until switched off (or until the end of ends_on, for a grounding counted in days).';
