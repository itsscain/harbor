-- Harbor 3 — live baseline. The repo's copies of the kiosk/sync functions had drifted
-- from production (several were changed live without the final body being committed).
-- These are the exact LIVE bodies (pg_get_functiondef, 2026-11-30) of the sync functions
-- this rework does not otherwise change, so the repo is the source of truth again.
-- Re-applying is a no-op. (kiosk_broadcast, kiosk_snapshot and rpc_kiosk_push are
-- committed in full, with their changes, in 0082.)

CREATE OR REPLACE FUNCTION public.rpc_kiosk_pull(p_secret uuid, p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_household uuid;
begin
  select household_id into v_household from public.device_pairings
  where device_secret = p_secret and status = 'paired' limit 1;
  if not found then
    raise exception 'unauthorized_device' using errcode = 'P0001';
  end if;
  update public.device_pairings set last_synced_at = now() where device_secret = p_secret;
  return public.kiosk_snapshot(v_household, p_since);
end;
$function$;

CREATE OR REPLACE FUNCTION public.rpc_kiosk_pair(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_pairing public.device_pairings;
  v_secret uuid;
begin
  select * into v_pairing from public.device_pairings
  where code = upper(trim(p_code)) and status = 'pending'
  limit 1;

  if not found then
    raise exception 'invalid_or_used_code' using errcode = 'P0001';
  end if;

  v_secret := gen_random_uuid();
  update public.device_pairings
    set device_secret = v_secret, status = 'paired',
        paired_at = now(), last_synced_at = now()
  where id = v_pairing.id;

  return jsonb_build_object(
    'device_secret', v_secret,
    'household_id', v_pairing.household_id,
    'kind', v_pairing.kind,
    'child_id', v_pairing.child_id,
    'snapshot', public.kiosk_snapshot(v_pairing.household_id, null)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.hard_delete_child(p_child uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_household uuid;
begin
  select household_id into v_household from public.children where id = p_child;
  if v_household is null then
    return;
  end if;
  if not (public.child_is_mine(p_child) or public.is_admin()) then
    raise exception 'not_authorized' using errcode = 'P0001';
  end if;
  -- Unassign from shared routines first — uuid[] has no FK to cascade for us.
  update public.routines
     set assigned_child_ids = array_remove(assigned_child_ids, p_child)
   where household_id = v_household and assigned_child_ids @> array[p_child];
  insert into public.kiosk_deletions (household_id, entity, entity_id)
  values (v_household, 'child', p_child);
  delete from public.children where id = p_child;
end;
$function$;

CREATE OR REPLACE FUNCTION public.reset_household(p_household uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (public.household_is_mine(p_household) or public.is_admin()) then
    raise exception 'not_authorized' using errcode = 'P0001';
  end if;
  insert into public.kiosk_deletions (household_id, entity, entity_id)
  select p_household, 'child', id from public.children where household_id = p_household;
  delete from public.children where household_id = p_household;
  -- Shared + person routines carry household_id and survive the children cascade;
  -- steps + overrides cascade off routines. Templates + people are household rows.
  delete from public.routines where household_id = p_household;
  delete from public.schedule_templates where household_id = p_household;
  delete from public.people where household_id = p_household;
  delete from public.events where household_id = p_household;
  delete from public.store_items where household_id = p_household;
  delete from public.list_items where household_id = p_household;
  delete from public.wall_messages where household_id = p_household;
  delete from public.reminders where household_id = p_household;
  delete from public.meals where household_id = p_household;
  delete from public.calm_tools where household_id = p_household;
  update public.households set settings = '{}'::jsonb where id = p_household;
end $function$;
