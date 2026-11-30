-- Restored from the live migration history (20260628144141) — it was applied but never
-- committed.
-- AI-Led Voice §5.5/§8 — a parent-reviewable log of child voice interactions + safety
-- flags. Written ONLY by the server route (service-role); parents read their household's.
create table if not exists public.voice_interactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  child_id uuid references public.children(id) on delete set null,
  transcript text,
  reply text,
  action text,
  distress boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists voice_interactions_hh_idx on public.voice_interactions (household_id, created_at desc);
create index if not exists voice_interactions_child_idx on public.voice_interactions (child_id);

alter table public.voice_interactions enable row level security;

-- Parents/admins read their household's log; no anon/authenticated INSERT policy, so only
-- the service-role server route can write (the wall never inserts these directly).
drop policy if exists voice_interactions_select on public.voice_interactions;
create policy voice_interactions_select on public.voice_interactions
  for select using ((select public.is_admin()) or public.household_is_mine(household_id));
