-- Harbor 3 · P1 — the family as members, safer sync, working photo uploads.
--
-- 1. kiosk_broadcast honours `harbor.mute_broadcast` (set locally by backfills and sync
--    jobs) so a bulk change sends no per-row nudges.
-- 2. people.profile_id — "this is me": links a grown-up's wall profile to their login.
--    Never sent to the wall (stripped from the snapshot).
-- 3. Every member gets a distinct color (backfill, muted).
-- 4. Photos: the child-photos bucket policies compared the CHILD's name to the file path
--    (`storage.foldername(ch.name)`), so every upload was denied. They now check the
--    object's own path against the caller's kids AND grown-ups; the bucket gets a 5 MB
--    limit and image types only.
-- 5. rpc_kiosk_push: each item runs in its own sub-block (one bad item no longer fails the
--    whole push and wedges the wall's outbox forever), and the reply lists what this
--    server `accepts` plus the ids that `failed`, so the wall clears only what landed.
-- kiosk_broadcast / kiosk_snapshot / rpc_kiosk_push are committed here in full (the live
-- bodies, 2026-11-30, plus these changes).

-- ── 1. Broadcast mute ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.kiosk_broadcast()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  rec record;
  hh uuid;
  tbl text := tg_table_name;
begin
  -- Bulk jobs (backfills, calendar syncs) mute per-row nudges and send one at the end.
  if coalesce(current_setting('harbor.mute_broadcast', true), '') = 'on' then
    return null;
  end if;

  if tg_op = 'DELETE' then rec := old; else rec := new; end if;

  if tbl in ('children','people','chores','calm_tools','house_rules','events','store_items',
             'list_items','wall_messages','reminders','meals','groundings','corners',
             'medications','medication_logs','skill_progress','person_completions',
             'schedule_templates','routine_child_overrides','wall_commands','requests',
             'learn_profiles','learn_assignments','learn_results') then
    hh := rec.household_id;
  elsif tbl = 'households' then
    hh := rec.id;
  elsif tbl = 'routines' then
    hh := coalesce(
      (select household_id from public.children where id = rec.child_id),
      (select household_id from public.people where id = rec.person_id),
      rec.household_id
    );
  elsif tbl = 'routine_steps' then
    select coalesce(c.household_id, p.household_id, r.household_id) into hh
    from public.routines r
    left join public.children c on c.id = r.child_id
    left join public.people p on p.id = r.person_id
    where r.id = rec.routine_id;
  elsif tbl in ('rewards','check_ins','reward_log') then
    hh := (select household_id from public.children where id = rec.child_id);
  end if;

  if hh is not null then
    perform realtime.send(
      jsonb_build_object('t', 'changed', 'tbl', tbl, 'at', extract(epoch from clock_timestamp())),
      'changed',
      'hh:' || hh::text,
      true
    );
  end if;
  return null;
end $function$;

-- One "something changed" nudge for a household (used after a muted bulk change).
CREATE OR REPLACE FUNCTION public.kiosk_nudge(p_household uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform realtime.send(
    jsonb_build_object('t', 'changed', 'tbl', 'bulk', 'at', extract(epoch from clock_timestamp())),
    'changed',
    'hh:' || p_household::text,
    true
  );
end $function$;
revoke all on function public.kiosk_nudge(uuid) from public, anon, authenticated;

-- ── 2. "This is me" ───────────────────────────────────────────────────────────
alter table public.people add column if not exists profile_id uuid references public.profiles(id) on delete set null;
create unique index if not exists people_household_profile_uniq
  on public.people (household_id, profile_id) where profile_id is not null and deleted_at is null;

-- ── 3. A distinct color for every member (grown-ups first, then kids, by order) ──
do $$
declare
  pal text[] := array['#FF7A66','#FF9E45','#FBC23D','#5FCB8E','#36C6D6','#37A2C9',
                      '#4AA8F0','#7C8CF8','#A57BF0','#D67BE0','#F472A8','#E0926B'];
  h record;
  m record;
  used text[];
  pick text;
begin
  perform set_config('harbor.mute_broadcast', 'on', true);
  for h in
    select distinct household_id as id from (
      select household_id from public.children where color is null and deleted_at is null
      union select household_id from public.people where color is null and deleted_at is null
    ) x
  loop
    select coalesce(array_agg(lower(color)), '{}') into used from (
      select color from public.children where household_id = h.id and color is not null and deleted_at is null
      union all
      select color from public.people where household_id = h.id and color is not null and deleted_at is null
    ) c;
    for m in
      select * from (
        select 'person' as kind, id, sort_order, 0 as grp from public.people
         where household_id = h.id and color is null and deleted_at is null
        union all
        select 'child', id, sort_order, 1 from public.children
         where household_id = h.id and color is null and deleted_at is null
      ) q order by grp, sort_order, id
    loop
      select c into pick from unnest(pal) with ordinality as t(c, i)
       where lower(c) <> all(used) order by i limit 1;
      if pick is null then
        pick := pal[1 + (coalesce(array_length(used, 1), 0) % array_length(pal, 1))];
      end if;
      if m.kind = 'child' then
        update public.children set color = pick where id = m.id;
      else
        update public.people set color = pick where id = m.id;
      end if;
      used := used || lower(pick);
    end loop;
  end loop;
end $$;

-- ── 4. Photos ─────────────────────────────────────────────────────────────────
-- True when an object path's first folder is one of the caller's kids or grown-ups.
CREATE OR REPLACE FUNCTION public.storage_member_is_mine(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.children c
     where c.id::text = (storage.foldername(p_name))[1] and public.household_is_mine(c.household_id)
  ) or exists (
    select 1 from public.people p
     where p.id::text = (storage.foldername(p_name))[1] and public.household_is_mine(p.household_id)
  );
$function$;
revoke all on function public.storage_member_is_mine(text) from public, anon;
grant execute on function public.storage_member_is_mine(text) to authenticated;

drop policy if exists child_photos_read on storage.objects;
drop policy if exists child_photos_insert on storage.objects;
drop policy if exists child_photos_update on storage.objects;
drop policy if exists child_photos_delete on storage.objects;
create policy child_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'child-photos' and public.storage_member_is_mine(name));
create policy child_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'child-photos' and public.storage_member_is_mine(name));
create policy child_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'child-photos' and public.storage_member_is_mine(name))
  with check (bucket_id = 'child-photos' and public.storage_member_is_mine(name));
create policy child_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'child-photos' and public.storage_member_is_mine(name));

update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg','image/png','image/webp']
 where id = 'child-photos';

-- ── 5a. Snapshot: never send a grown-up's login link to the wall ──────────────
CREATE OR REPLACE FUNCTION public.kiosk_snapshot(p_household uuid, p_since timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'household', (select jsonb_build_object('id', h.id, 'name', h.name, 'plus_active', h.plus_active, 'parent_pin_set', (h.parent_pin_hash is not null), 'parent_pin_hash', h.parent_pin_hash, 'settings', h.settings) from public.households h where h.id = p_household),
    'children', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order) from public.children c where c.household_id = p_household and ((p_since is null and c.deleted_at is null) or (p_since is not null and c.updated_at > p_since))), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(to_jsonb(pe) - 'profile_id' order by pe.sort_order) from public.people pe where pe.household_id = p_household and ((p_since is null and pe.deleted_at is null) or (p_since is not null and pe.updated_at > p_since))), '[]'::jsonb),
    'routines', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order) from public.routines r left join public.children c on c.id = r.child_id left join public.people p on p.id = r.person_id where coalesce(c.household_id, p.household_id, r.household_id) = p_household and ((p_since is null and r.deleted_at is null) or (p_since is not null and r.updated_at > p_since))), '[]'::jsonb),
    'steps', coalesce((select jsonb_agg(to_jsonb(s) order by s.order_index) from public.routine_steps s join public.routines r on r.id = s.routine_id left join public.children c on c.id = r.child_id left join public.people p on p.id = r.person_id where coalesce(c.household_id, p.household_id, r.household_id) = p_household and ((p_since is null and s.deleted_at is null) or (p_since is not null and s.updated_at > p_since))), '[]'::jsonb),
    'schedule_templates', coalesce((select jsonb_agg(to_jsonb(st) order by st.sort_order) from public.schedule_templates st where st.household_id = p_household and ((p_since is null and st.deleted_at is null) or (p_since is not null and st.updated_at > p_since))), '[]'::jsonb),
    'routine_child_overrides', coalesce((select jsonb_agg(to_jsonb(ro)) from public.routine_child_overrides ro where ro.household_id = p_household and ((p_since is null and ro.deleted_at is null) or (p_since is not null and ro.updated_at > p_since))), '[]'::jsonb),
    'chores', coalesce((select jsonb_agg(to_jsonb(ch) order by ch.sort_order) from public.chores ch join public.children c on c.id = ch.child_id where c.household_id = p_household and ((p_since is null and ch.deleted_at is null) or (p_since is not null and ch.updated_at > p_since))), '[]'::jsonb),
    'medications', coalesce((select jsonb_agg(to_jsonb(md) order by md.sort_order) from public.medications md join public.children c on c.id = md.child_id where c.household_id = p_household and ((p_since is null and md.deleted_at is null) or (p_since is not null and md.updated_at > p_since))), '[]'::jsonb),
    'medication_logs', coalesce((select jsonb_agg(to_jsonb(ml)) from public.medication_logs ml join public.children c on c.id = ml.child_id where c.household_id = p_household and ml.dose_date >= (current_date - 1) and (p_since is null or ml.created_at > p_since)), '[]'::jsonb),
    'skill_progress', coalesce((select jsonb_agg(to_jsonb(sp)) from public.skill_progress sp join public.children c on c.id = sp.child_id where c.household_id = p_household and (p_since is null or sp.updated_at > p_since)), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(to_jsonb(rw)) from public.rewards rw join public.children c on c.id = rw.child_id where c.household_id = p_household and (p_since is null or rw.updated_at > p_since)), '[]'::jsonb),
    'calm_tools', coalesce((select jsonb_agg(to_jsonb(ct) order by ct.sort_order) from public.calm_tools ct where ct.household_id = p_household and ((p_since is null and ct.deleted_at is null) or (p_since is not null and ct.updated_at > p_since))), '[]'::jsonb),
    'house_rules', coalesce((select jsonb_agg(to_jsonb(hr) order by hr.sort_order) from public.house_rules hr where hr.household_id = p_household and ((p_since is null and hr.deleted_at is null) or (p_since is not null and hr.updated_at > p_since))), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.starts_at) from public.events e where e.household_id = p_household and ((p_since is null and e.deleted_at is null) or (p_since is not null and e.updated_at > p_since))), '[]'::jsonb),
    'store_items', coalesce((select jsonb_agg(to_jsonb(si) order by si.sort_order) from public.store_items si where si.household_id = p_household and ((p_since is null and si.deleted_at is null) or (p_since is not null and si.updated_at > p_since))), '[]'::jsonb),
    'list_items', coalesce((select jsonb_agg(to_jsonb(li) order by li.sort_order) from public.list_items li where li.household_id = p_household and ((p_since is null and li.deleted_at is null) or (p_since is not null and li.updated_at > p_since))), '[]'::jsonb),
    'wall_messages', coalesce((select jsonb_agg(to_jsonb(wm) order by wm.created_at) from public.wall_messages wm where wm.household_id = p_household and ((p_since is null and wm.deleted_at is null) or (p_since is not null and wm.updated_at > p_since))), '[]'::jsonb),
    'wall_commands', coalesce((select jsonb_agg(to_jsonb(wc) order by wc.created_at) from public.wall_commands wc where wc.household_id = p_household and wc.expires_at > now()), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(to_jsonb(rq) order by rq.created_at desc) from public.requests rq where rq.household_id = p_household and (rq.status = 'pending' or rq.decided_at > now() - interval '15 minutes')), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(to_jsonb(rm) order by rm.due_date) from public.reminders rm where rm.household_id = p_household and ((p_since is null and rm.deleted_at is null) or (p_since is not null and rm.updated_at > p_since))), '[]'::jsonb),
    'meals', coalesce((select jsonb_agg(to_jsonb(m) order by m.date, m.sort_order) from public.meals m where m.household_id = p_household and ((p_since is null and m.deleted_at is null) or (p_since is not null and m.updated_at > p_since))), '[]'::jsonb),
    'groundings', coalesce((select jsonb_agg(to_jsonb(g)) from public.groundings g join public.children c on c.id = g.child_id where c.household_id = p_household and ((p_since is null and g.deleted_at is null and g.status = 'active') or (p_since is not null and g.updated_at > p_since))), '[]'::jsonb),
    'corners', coalesce((select jsonb_agg(to_jsonb(co)) from public.corners co join public.children c on c.id = co.child_id where c.household_id = p_household and ((p_since is null and co.deleted_at is null and co.status = 'active' and (co.started_at + make_interval(mins => co.duration_minutes)) > now()) or (p_since is not null and co.updated_at > p_since))), '[]'::jsonb),
    'completions', coalesce((
      select jsonb_agg(jsonb_build_object('child_id', rl.child_id, 'ref', coalesce(rl.step_id, rl.chore_id), 'kind', case when rl.step_id is not null then 'step' else 'chore' end, 'at', rl.created_at))
      from public.reward_log rl join public.children c on c.id = rl.child_id
      where c.household_id = p_household and rl.deleted_at is null and rl.reason in ('step','chore')
        and coalesce(rl.step_id, rl.chore_id) is not null and rl.created_at >= (now() - interval '2 days')
    ), '[]'::jsonb),
    'deletions', case when p_since is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('entity', d.entity, 'entity_id', d.entity_id)) from public.kiosk_deletions d where d.household_id = p_household and d.deleted_at > p_since), '[]'::jsonb) end,
    'server_time', now()
  );
$function$;

-- ── 5b. Push: per-item isolation + the accepts/failed handshake ───────────────
CREATE OR REPLACE FUNCTION public.rpc_kiosk_push(p_secret uuid, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_household uuid;
  v_item jsonb;
  v_child uuid;
  v_person uuid;
  v_med uuid;
  v_step uuid;
  v_chore uuid;
  v_opid text;
  v_points int;
  v_applied int := 0;
  v_failed jsonb := '[]'::jsonb;
  v_future timestamptz := now() + interval '2 minutes';
begin
  select household_id into v_household from public.device_pairings
  where device_secret = p_secret and status = 'paired' limit 1;
  if not found then
    raise exception 'unauthorized_device' using errcode = 'P0001';
  end if;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'check_ins', '[]'::jsonb)) loop
    begin
      v_child := (v_item ->> 'child_id')::uuid;
      if exists (select 1 from public.children c where c.id = v_child and c.household_id = v_household) then
        insert into public.check_ins (child_id, feeling, note, created_at)
        values (v_child, coalesce(v_item ->> 'feeling', 'unknown'), v_item ->> 'note',
                coalesce((v_item ->> 'created_at')::timestamptz, now()));
        v_applied := v_applied + 1;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'completions', '[]'::jsonb)) loop
    begin
      continue when coalesce((v_item ->> 'created_at')::timestamptz, now()) > v_future;
      v_child := (v_item ->> 'child_id')::uuid;
      v_step := nullif(v_item ->> 'step_id', '')::uuid;
      v_opid := nullif(v_item ->> 'op_id', '');
      select s.reward_points into v_points
      from public.routine_steps s
      join public.routines r on r.id = s.routine_id
      join public.children c on c.id = v_child and c.household_id = v_household
      where s.id = v_step and s.deleted_at is null
        and (r.child_id = v_child
             or (r.scope = 'shared' and r.household_id = v_household
                 and v_child = any(coalesce(r.assigned_child_ids, '{}'::uuid[]))))
        and not exists (select 1 from public.routine_child_overrides o
                        where o.routine_id = r.id and o.child_id = v_child
                          and o.deleted_at is null and not o.enabled);
      if found then
        insert into public.reward_log (child_id, delta, reason, step_id, client_op_id, created_at)
        values (v_child, v_points, 'step', v_step, v_opid, coalesce((v_item ->> 'created_at')::timestamptz, now()))
        on conflict (client_op_id) do nothing;
        if found then
          insert into public.rewards (child_id, points_total) values (v_child, 0) on conflict (child_id) do nothing;
          update public.rewards set points_total = points_total + v_points where child_id = v_child;
          v_applied := v_applied + 1;
        end if;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'chore_dones', '[]'::jsonb)) loop
    begin
      continue when coalesce((v_item ->> 'created_at')::timestamptz, now()) > v_future;
      v_child := (v_item ->> 'child_id')::uuid;
      v_chore := nullif(v_item ->> 'chore_id', '')::uuid;
      v_opid := nullif(v_item ->> 'op_id', '');
      select ch.points into v_points
      from public.chores ch
      where ch.id = v_chore and ch.household_id = v_household and ch.deleted_at is null
        and (ch.child_id = v_child or (ch.rotation_member_ids is not null and ch.rotation_member_ids @> to_jsonb(v_child::text)))
        and exists (select 1 from public.children c where c.id = v_child and c.household_id = v_household);
      if found then
        insert into public.reward_log (child_id, delta, reason, chore_id, client_op_id, created_at)
        values (v_child, v_points, 'chore', v_chore, v_opid, coalesce((v_item ->> 'created_at')::timestamptz, now()))
        on conflict (client_op_id) do nothing;
        if found then
          insert into public.rewards (child_id, points_total) values (v_child, 0) on conflict (child_id) do nothing;
          update public.rewards set points_total = points_total + v_points where child_id = v_child;
          v_applied := v_applied + 1;
        end if;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'person_completions', '[]'::jsonb)) loop
    begin
      continue when coalesce((v_item ->> 'created_at')::timestamptz, now()) > v_future;
      v_person := (v_item ->> 'person_id')::uuid;
      v_step := nullif(v_item ->> 'step_id', '')::uuid;
      v_opid := nullif(v_item ->> 'op_id', '');
      if exists (select 1 from public.people pe where pe.id = v_person and pe.household_id = v_household) then
        insert into public.person_completions (household_id, person_id, step_id, client_op_id, created_at)
        values (v_household, v_person, v_step, v_opid, coalesce((v_item ->> 'created_at')::timestamptz, now()))
        on conflict (client_op_id) do nothing;
        if found then v_applied := v_applied + 1; end if;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'med_logs', '[]'::jsonb)) loop
    begin
      continue when coalesce((v_item ->> 'created_at')::timestamptz, now()) > v_future;
      v_child := (v_item ->> 'child_id')::uuid;
      v_med := nullif(v_item ->> 'medication_id', '')::uuid;
      v_opid := nullif(v_item ->> 'op_id', '');
      if exists (select 1 from public.medications md join public.children c on c.id = md.child_id
                 where md.id = v_med and c.id = v_child and c.household_id = v_household) then
        insert into public.medication_logs
          (household_id, child_id, medication_id, dose_date, dose_time, status, confirmed_by, client_op_id, taken_at, created_at)
        values (v_household, v_child, v_med,
                coalesce((v_item ->> 'dose_date')::date, current_date),
                nullif(v_item ->> 'dose_time', ''),
                coalesce(v_item ->> 'status', 'taken'),
                nullif(v_item ->> 'confirmed_by', ''),
                v_opid,
                coalesce((v_item ->> 'taken_at')::timestamptz, now()),
                coalesce((v_item ->> 'created_at')::timestamptz, now()))
        on conflict (client_op_id) do nothing;
        if found then v_applied := v_applied + 1; end if;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'skill_progress', '[]'::jsonb)) loop
    begin
      v_child := (v_item ->> 'child_id')::uuid;
      v_step := nullif(v_item ->> 'step_id', '')::uuid;
      if exists (
        select 1 from public.routine_steps s
        join public.routines r on r.id = s.routine_id
        join public.children c on c.id = v_child and c.household_id = v_household
        where s.id = v_step
          and (r.child_id = v_child
               or (r.scope = 'shared' and r.household_id = v_household
                   and v_child = any(coalesce(r.assigned_child_ids, '{}'::uuid[]))))
          and not exists (select 1 from public.routine_child_overrides o
                          where o.routine_id = r.id and o.child_id = v_child
                            and o.deleted_at is null and not o.enabled)
      ) then
        insert into public.skill_progress as sp (household_id, child_id, step_id, streak, level_earned, last_date)
        values (v_household, v_child, v_step,
                coalesce((v_item ->> 'streak')::int, 0),
                coalesce((v_item ->> 'level_earned')::int, 0),
                nullif(v_item ->> 'last_date', '')::date)
        on conflict (child_id, step_id) do update
          set streak = excluded.streak,
              level_earned = greatest(sp.level_earned, excluded.level_earned),
              last_date = excluded.last_date,
              updated_at = now();
        v_applied := v_applied + 1;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'redemptions', '[]'::jsonb)) loop
    begin
      continue when coalesce((v_item ->> 'created_at')::timestamptz, now()) > v_future;
      v_child := (v_item ->> 'child_id')::uuid;
      v_opid := nullif(v_item ->> 'op_id', '');
      v_points := abs(coalesce((v_item ->> 'points')::int, 0));
      if exists (select 1 from public.children c where c.id = v_child and c.household_id = v_household) then
        insert into public.reward_log (child_id, delta, reason, store_item_id, client_op_id, created_at)
        values (v_child, -v_points, coalesce(v_item ->> 'label', v_item ->> 'reason', 'reward'),
                nullif(v_item ->> 'store_item_id', '')::uuid, v_opid, coalesce((v_item ->> 'created_at')::timestamptz, now()))
        on conflict (client_op_id) do nothing;
        if found then
          insert into public.rewards (child_id, points_total) values (v_child, 0) on conflict (child_id) do nothing;
          update public.rewards set points_total = greatest(0, points_total - v_points) where child_id = v_child;
          v_applied := v_applied + 1;
        end if;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'list_ops', '[]'::jsonb)) loop
    begin
      if (v_item ->> 'op') = 'add' then
        insert into public.list_items (id, household_id, list_kind, name, category, quantity, added_by_label, created_at)
        values (coalesce(nullif(v_item ->> 'client_id', '')::uuid, gen_random_uuid()), v_household,
                coalesce(v_item ->> 'list_kind', 'grocery'), coalesce(v_item ->> 'name', 'Item'),
                v_item ->> 'category', v_item ->> 'quantity', v_item ->> 'added_by_label',
                coalesce((v_item ->> 'created_at')::timestamptz, now()))
        on conflict (id) do nothing;
        v_applied := v_applied + 1;
      elsif (v_item ->> 'op') = 'check' then
        update public.list_items set checked = coalesce((v_item ->> 'checked')::boolean, true), updated_at = now()
        where id = (v_item ->> 'id')::uuid and household_id = v_household;
        v_applied := v_applied + 1;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'client_id', v_item ->> 'id', ''));
    end;
  end loop;

  -- Requests (Command §3): a kid asks a grown-up for something. Points-free; parents
  -- get an instant push (requests_notify trigger) and approve/deny from /app.
  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'requests', '[]'::jsonb)) loop
    begin
      v_child := (v_item ->> 'child_id')::uuid;
      v_opid := nullif(v_item ->> 'op_id', '');
      if exists (select 1 from public.children c where c.id = v_child and c.household_id = v_household) then
        insert into public.requests (household_id, child_id, kind, amount, body, client_op_id)
        values (v_household, v_child,
                coalesce(nullif(v_item ->> 'kind', ''), 'other'),
                nullif(v_item ->> 'amount', '')::int,
                nullif(v_item ->> 'body', ''),
                v_opid)
        on conflict (client_op_id) do nothing;
        if found then v_applied := v_applied + 1; end if;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  update public.device_pairings set last_synced_at = now() where device_secret = p_secret;
  return jsonb_build_object(
    'ok', true,
    'applied', v_applied,
    -- What this server understands; the wall keeps (and retries) anything else.
    'accepts', jsonb_build_array('check_ins', 'completions', 'chore_dones', 'person_completions', 'med_logs',
                                 'skill_progress', 'redemptions', 'list_ops:add', 'list_ops:check', 'requests'),
    -- Ids (op_id / client_id / id) of items that hit an error and were skipped.
    'failed', (select coalesce(jsonb_agg(f), '[]'::jsonb) from jsonb_array_elements(v_failed) f where f <> '""'::jsonb),
    'server_time', now()
  );
end;
$function$;
