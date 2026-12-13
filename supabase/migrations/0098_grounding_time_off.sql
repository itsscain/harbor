-- 0098 · Stars for time off a grounding.
--
-- A family can let a grounded kid trade stars for time off their grounding ("Take 1 hour off ·
-- 50 stars"): households.settings.groundedTimeOff = { on, stars, kind: 'minutes' | 'percent',
-- amount }. It only applies to a grounding with a set end (`ends_at`, 0097).
--
--   * `groundings.earned_back_min` — how much has been earned back so far, so the wall can draw
--     the finish line moving closer and the phone can say so.
--   * `kiosk_ground_time_off(secret, child, op)` — the trade, all or nothing: the wall proves
--     itself with its device secret, the price is read from the family's setting (never from the
--     wall), the stars leave the ledger and the end time moves in one transaction. At most HALF
--     of the grounding as it was set can be earned back, so it stays a consequence. Asking twice
--     with the same op changes nothing the second time.
--
-- Called by /api/kiosk/time-off with the service role (which then tells the grown-ups' phones),
-- so it is not exposed to the anon or signed-in roles.

alter table public.groundings add column if not exists earned_back_min integer not null default 0;
comment on column public.groundings.earned_back_min is
  'Minutes of this grounding the kid has earned back with stars (kiosk_ground_time_off). The end as first set = ends_at + earned_back_min.';

create or replace function public.kiosk_ground_time_off(p_secret uuid, p_child uuid, p_op text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_household uuid;
  v_name text;
  v_set jsonb;
  v_tz text;
  v_cost int;
  v_amount int;
  v_g public.groundings%rowtype;
  v_left int;
  v_want int;
  v_took int;
  v_room int;
  v_have int;
begin
  select household_id into v_household from public.device_pairings
  where device_secret = p_secret and status = 'paired' limit 1;
  if not found then
    raise exception 'unauthorized_device' using errcode = 'P0001';
  end if;

  select c.name into v_name from public.children c
  where c.id = p_child and c.household_id = v_household and c.deleted_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'child');
  end if;

  select h.settings -> 'groundedTimeOff', coalesce(nullif(h.settings ->> 'timezone', ''), 'America/New_York')
    into v_set, v_tz from public.households h where h.id = v_household;
  if v_set is null or (v_set ->> 'on') is distinct from 'true' then
    return jsonb_build_object('ok', false, 'reason', 'off');
  end if;
  v_cost := greatest(1, least(100000, coalesce((v_set ->> 'stars')::int, 50)));
  v_amount := greatest(1, least(1440, coalesce((v_set ->> 'amount')::int, 60)));

  -- A retry of a trade that already went through: nothing more happens.
  if p_op is not null and exists (select 1 from public.reward_log rl where rl.client_op_id = p_op) then
    return jsonb_build_object(
      'ok', true, 'again', true, 'took_min', 0, 'cost', 0, 'name', v_name, 'tz', v_tz,
      'ends_at', (select g.ends_at from public.groundings g where g.child_id = p_child and g.status = 'active' and g.deleted_at is null limit 1),
      'points', coalesce((select rw.points_total from public.rewards rw where rw.child_id = p_child), 0));
  end if;

  select * into v_g from public.groundings g
  where g.child_id = p_child and g.status = 'active' and g.deleted_at is null and g.ends_at is not null and g.ends_at > now()
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_end');
  end if;

  v_left := greatest(1, ceil(extract(epoch from (v_g.ends_at - now())) / 60.0)::int);
  v_want := case
    when (v_set ->> 'kind') = 'percent' then greatest(5, (ceil(v_left * least(v_amount, 90) / 100.0 / 5.0) * 5)::int)
    else v_amount
  end;
  -- (Less than a whole trade left to go: it takes off what's left.)
  v_took := least(v_want, v_left);
  -- Half of the grounding as it was first set, less what's been earned back already.
  v_room := floor(extract(epoch from ((v_g.ends_at + make_interval(mins => v_g.earned_back_min)) - v_g.created_at)) / 120.0)::int - v_g.earned_back_min;
  if v_took > v_room then
    return jsonb_build_object('ok', false, 'reason', 'cap');
  end if;

  insert into public.rewards (child_id, points_total) values (p_child, 0) on conflict (child_id) do nothing;
  select rw.points_total into v_have from public.rewards rw where rw.child_id = p_child for update;
  if coalesce(v_have, 0) < v_cost then
    return jsonb_build_object('ok', false, 'reason', 'stars', 'need', v_cost - coalesce(v_have, 0));
  end if;

  insert into public.reward_log (child_id, delta, reason, client_op_id) values (p_child, -v_cost, 'Time off grounding', p_op);
  update public.rewards set points_total = points_total - v_cost, updated_at = now() where child_id = p_child;
  update public.groundings
    set ends_at = ends_at - make_interval(mins => v_took), earned_back_min = earned_back_min + v_took
    where id = v_g.id
    returning * into v_g;

  return jsonb_build_object(
    'ok', true, 'took_min', v_took, 'cost', v_cost, 'ends_at', v_g.ends_at, 'ended', v_g.ends_at <= now(),
    'earned_back_min', v_g.earned_back_min, 'points', v_have - v_cost, 'name', v_name, 'tz', v_tz, 'household', v_household);
end
$function$;

revoke all on function public.kiosk_ground_time_off(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.kiosk_ground_time_off(uuid, uuid, text) to service_role;
