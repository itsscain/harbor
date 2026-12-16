-- 0103 — The voyage: a kid's rank (sea miles), and the pace of the star store.
--
-- lib/voyage.ts says what this is and what it's built on. The short of it: everything a kid
-- finishes is worth a few sea miles, miles are never spent and nothing takes them away, and a
-- rank is how far they've come. Miles are COUNTED from the star records that already exist
-- (reward_log), so there is nothing new to keep in step and nothing a wall could get wrong:
--   a routine step 1 · a chore 2 · a lesson 1 · a grown-up's praise 3 · a good day 5 ·
--   a full week 10 · anything else earned 1 · anything spent or taken 0.
-- A step that earns no stars still leaves a record (delta 0), so it still counts.

-- ── What one star record is worth in miles (lib/voyage.ts rowMiles says the same) ──────────
create or replace function public.reward_miles(p_delta integer, p_step uuid, p_chore uuid, p_store uuid, p_reason text)
returns integer
language sql
immutable
set search_path to ''
as $$
  select case
    when p_delta < 0 or p_store is not null then 0
    when p_step is not null then 1
    when p_chore is not null then 2
    when p_delta = 0 then 0
    when p_reason = 'week' then 10
    when p_reason = 'good_day' then 5
    when p_reason like 'adjust:%' then 3
    else 1
  end
$$;

-- ── A kid's miles so far ────────────────────────────────────────────────────────────────────
-- (Runs as whoever asks: a grown-up sees their own family's through the table's own policies;
--  the wall's snapshot runs it as the owner.)
create or replace function public.kid_miles(p_child uuid)
returns integer
language sql
stable
set search_path to ''
as $$
  select coalesce(sum(public.reward_miles(l.delta, l.step_id, l.chore_id, l.store_item_id, l.reason)), 0)::integer
  from public.reward_log l
  where l.child_id = p_child and l.deleted_at is null
$$;

-- ── A kid's usual day of stars ──────────────────────────────────────────────────────────────
-- The middle one of their days with anything earned, over the last three weeks (so one big
-- bonus, or a day away, doesn't move it). 0 until there are three such days.
create or replace function public.kid_star_pace(p_child uuid)
returns integer
language sql
stable
set search_path to ''
as $$
  with tz as (
    select coalesce(nullif(h.settings ->> 'timezone', ''), 'America/New_York') as tz
    from public.children c join public.households h on h.id = c.household_id
    where c.id = p_child
  ), days as (
    select sum(l.delta) as earned
    from public.reward_log l
    where l.child_id = p_child and l.deleted_at is null and l.delta > 0
      and l.created_at > now() - interval '21 days'
    group by (l.created_at at time zone coalesce((select tz from tz), 'America/New_York'))::date
  )
  select case when count(*) >= 3 then round(percentile_cont(0.5) within group (order by earned))::integer else 0 end
  from days
$$;

revoke all on function public.reward_miles(integer, uuid, uuid, uuid, text) from public, anon;
revoke all on function public.kid_miles(uuid) from public, anon;
revoke all on function public.kid_star_pace(uuid) from public, anon;
grant execute on function public.reward_miles(integer, uuid, uuid, uuid, text) to authenticated, service_role;
grant execute on function public.kid_miles(uuid) to authenticated, service_role;
grant execute on function public.kid_star_pace(uuid) to authenticated, service_role;

-- ── For the phone: every kid of a family at once ────────────────────────────────────────────
create or replace function public.rpc_kids_voyage(p_household uuid)
returns table (child_id uuid, miles integer, per_day integer)
language sql
stable
set search_path to ''
as $$
  select c.id, public.kid_miles(c.id), public.kid_star_pace(c.id)
  from public.children c
  where c.household_id = p_household and c.deleted_at is null
$$;
revoke all on function public.rpc_kids_voyage(uuid) from public, anon;
grant execute on function public.rpc_kids_voyage(uuid) to authenticated, service_role;

-- ── A full week: its stars, once ────────────────────────────────────────────────────────────
-- Called by the pulse when a kid's good days this week reach the family's goal. The same week
-- twice does nothing. (Its record is worth 10 miles: reward_miles above.)
create or replace function public.voyage_week_bonus(p_child uuid, p_monday date, p_stars integer)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare v_n int := greatest(0, least(500, coalesce(p_stars, 0)));
begin
  if p_child is null or p_monday is null then
    return false;
  end if;
  insert into public.reward_log (child_id, delta, reason, client_op_id)
  values (p_child, greatest(v_n, 1), 'week', 'week:' || p_child::text || ':' || p_monday::text)
  on conflict (client_op_id) do nothing;
  if not found then
    return false;
  end if;
  insert into public.rewards (child_id, points_total) values (p_child, 0) on conflict (child_id) do nothing;
  update public.rewards set points_total = points_total + greatest(v_n, 1), updated_at = now() where child_id = p_child;
  return true;
end $$;
revoke all on function public.voyage_week_bonus(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.voyage_week_bonus(uuid, date, integer) to service_role;

-- ── The wall's snapshot: each kid's rewards row also says their miles and their usual day ───
-- (Patched in place from the LIVE definition, so nothing else in it can drift: the one line
--  that builds 'rewards' is swapped, and the migration stops if that line isn't there.)
do $$
declare
  v_def text;
  v_old text := $q$'rewards', coalesce((select jsonb_agg(to_jsonb(rw)) from public.rewards rw join public.children c on c.id = rw.child_id where c.household_id = p_household and (p_since is null or rw.updated_at > p_since)), '[]'::jsonb),$q$;
  v_new text := $q$'rewards', coalesce((select jsonb_agg(to_jsonb(rw) || jsonb_build_object('miles', public.kid_miles(rw.child_id), 'per_day', public.kid_star_pace(rw.child_id))) from public.rewards rw join public.children c on c.id = rw.child_id where c.household_id = p_household and (p_since is null or rw.updated_at > p_since)), '[]'::jsonb),$q$;
begin
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'kiosk_snapshot';
  if v_def is null then
    raise exception 'kiosk_snapshot not found';
  end if;
  if position(v_new in v_def) > 0 then
    return; -- already has it
  end if;
  if position(v_old in v_def) = 0 then
    raise exception 'kiosk_snapshot: the rewards line is not the one this migration expects';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
