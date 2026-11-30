-- Harbor 3 · P3 — chores for everyone (grown-ups too), "anyone can do it" chores, and a record
-- of who did what that the wall's week chart and Today read.
--
--   chores.assignee_ids  — kids and/or grown-ups (empty + mode 'anyone' = the whole family)
--   chores.assign_mode   — each (everyone listed does it) · rotate (one per week, in turn) ·
--                          anyone (first one to do it today gets it)
--   chores.due_date      — a one-time chore on that date (null = repeats on days_of_week)
--   chores_compat        — keeps child_id / rotation_member_ids right for older walls and writers
--                          (child_id = the first kid; FK now SET NULL so removing a kid never takes a
--                          shared chore with them)
--   chore_completions    — one row per member per chore per day (claim_key: an "anyone"/"rotate"
--                          chore is done once a day). Kids' stars still go through reward_log.
--   chore_mark_apply()   — THE rule for checking a chore off (wall push + phone share it)
--   rpc_mark_chore()     — the phone: tick / untick for any family member (untick takes stars back)
--   rpc_kiosk_push       — new category chore_marks (+ accepts); old chore_dones also leave a mark
--   kiosk_snapshot       — chores by household (not only kids'), + chore_completions (≈10 days)
--   hard_delete_child    — removes a kid from shared chores instead of deleting them

-- ── 1. Chores for anyone ──────────────────────────────────────────────────────
alter table public.chores
  add column if not exists assignee_ids uuid[] not null default '{}',
  add column if not exists assign_mode text not null default 'each',
  add column if not exists due_date date;
alter table public.chores drop constraint if exists chores_assign_mode_check;
alter table public.chores add constraint chores_assign_mode_check check (assign_mode in ('each', 'rotate', 'anyone'));
alter table public.chores alter column child_id drop not null;
alter table public.chores drop constraint if exists chores_child_id_fkey;
alter table public.chores add constraint chores_child_id_fkey foreign key (child_id) references public.children(id) on delete set null;
create index if not exists chores_household_live_idx on public.chores (household_id) where deleted_at is null;
create index if not exists chores_assignees_gin on public.chores using gin (assignee_ids);

CREATE OR REPLACE FUNCTION public.chores_compat()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_new boolean;
  v_kids uuid[];
begin
  -- Which side did the writer change? New writers set assignee_ids / assign_mode; older ones
  -- (an old phone, the AI helper) set child_id / rotation_member_ids.
  if tg_op = 'INSERT' then
    v_new := coalesce(array_length(new.assignee_ids, 1), 0) > 0 or new.assign_mode = 'anyone';
  else
    v_new := new.assignee_ids is distinct from old.assignee_ids or new.assign_mode is distinct from old.assign_mode;
  end if;

  if not v_new and (tg_op = 'INSERT' or new.child_id is distinct from old.child_id
                    or new.rotation_member_ids is distinct from old.rotation_member_ids) then
    if jsonb_typeof(new.rotation_member_ids) = 'array' and jsonb_array_length(new.rotation_member_ids) >= 2 then
      select coalesce(array_agg(x::uuid), '{}') into new.assignee_ids
        from jsonb_array_elements_text(new.rotation_member_ids) as x
       where x ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
      new.assign_mode := 'rotate';
    elsif new.child_id is not null then
      new.assignee_ids := array[new.child_id];
      new.assign_mode := 'each';
    end if;
  end if;

  -- Only this family's members, each once, in the order picked.
  select coalesce(array_agg(m order by ord), '{}') into new.assignee_ids
    from (select distinct on (t.m) t.m, t.ord
            from unnest(coalesce(new.assignee_ids, '{}')) with ordinality as t(m, ord)
           where exists (select 1 from public.children c where c.id = t.m and c.household_id = new.household_id)
              or exists (select 1 from public.people pe where pe.id = t.m and pe.household_id = new.household_id)
           order by t.m, t.ord) s;

  -- What older walls read: the first kid, and the kids taking turns.
  select coalesce(array_agg(t.m order by t.ord), '{}') into v_kids
    from unnest(new.assignee_ids) with ordinality as t(m, ord)
   where exists (select 1 from public.children c where c.id = t.m);
  new.child_id := v_kids[1];
  new.rotation_member_ids := case when new.assign_mode = 'rotate' and coalesce(array_length(v_kids, 1), 0) >= 2
                                  then to_jsonb(v_kids::text[]) else null end;
  return new;
end $function$;
revoke all on function public.chores_compat() from public, anon, authenticated;

drop trigger if exists chores_compat on public.chores;
create trigger chores_compat before insert or update on public.chores
  for each row execute function public.chores_compat();

-- Backfill (quietly — one nudge per family after).
do $$
declare v_hh uuid;
begin
  perform set_config('harbor.mute_broadcast', 'on', true);
  update public.chores
     set assignee_ids = case when jsonb_typeof(rotation_member_ids) = 'array' and jsonb_array_length(rotation_member_ids) >= 2
                             then (select coalesce(array_agg(x::uuid), '{}') from jsonb_array_elements_text(rotation_member_ids) as x)
                             when child_id is not null then array[child_id] else '{}' end,
         assign_mode = case when jsonb_typeof(rotation_member_ids) = 'array' and jsonb_array_length(rotation_member_ids) >= 2
                            then 'rotate' else 'each' end
   where coalesce(array_length(assignee_ids, 1), 0) = 0;
  perform set_config('harbor.mute_broadcast', '', true);
  for v_hh in select distinct household_id from public.chores loop
    perform public.kiosk_nudge(v_hh);
  end loop;
end $$;

drop policy if exists chores_all on public.chores;
create policy chores_all on public.chores for all
  using ((select public.is_admin()) or public.household_is_mine(household_id))
  with check ((select public.is_admin()) or public.household_is_mine(household_id));

-- ── 2. Who did what ───────────────────────────────────────────────────────────
create table if not exists public.chore_completions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  chore_id uuid not null references public.chores(id) on delete cascade,
  member_id uuid not null,
  day date not null,
  claim_key text not null,
  client_op_id text,
  points int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists chore_completions_claim_uniq on public.chore_completions (claim_key) where deleted_at is null;
create unique index if not exists chore_completions_op_uniq on public.chore_completions (client_op_id);
create index if not exists chore_completions_hh_day_idx on public.chore_completions (household_id, day);
create index if not exists chore_completions_chore_idx on public.chore_completions (chore_id);
alter table public.chore_completions enable row level security;
drop policy if exists chore_completions_rw on public.chore_completions;
create policy chore_completions_rw on public.chore_completions for all
  using ((select public.is_admin()) or public.household_is_mine(household_id))
  with check ((select public.is_admin()) or public.household_is_mine(household_id));
drop trigger if exists set_updated_at on public.chore_completions;
create trigger set_updated_at before update on public.chore_completions
  for each row execute function public.set_updated_at();

-- Walls hear about marks made elsewhere (the phone, another wall).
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
  if coalesce(current_setting('harbor.mute_broadcast', true), '') = 'on' then
    return null;
  end if;

  if tg_op = 'DELETE' then rec := old; else rec := new; end if;

  if tbl in ('children','people','chores','calm_tools','house_rules','events','store_items',
             'list_items','wall_messages','reminders','meals','groundings','corners',
             'medications','medication_logs','skill_progress','person_completions',
             'schedule_templates','routine_child_overrides','wall_commands','requests',
             'learn_profiles','learn_assignments','learn_results','calendar_sources',
             'chore_completions') then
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

drop trigger if exists kiosk_broadcast_t on public.chore_completions;
create trigger kiosk_broadcast_t after insert or update or delete on public.chore_completions
  for each row execute function public.kiosk_broadcast();

-- Recent kid chores from before this migration, so this week's chart isn't empty.
insert into public.chore_completions (household_id, chore_id, member_id, day, claim_key, client_op_id, points, created_at)
select ch.household_id, rl.chore_id, rl.child_id,
       (rl.created_at at time zone coalesce(nullif(h.settings ->> 'timezone', ''), 'America/New_York'))::date,
       rl.chore_id::text || ':' || rl.child_id::text || ':' ||
         (rl.created_at at time zone coalesce(nullif(h.settings ->> 'timezone', ''), 'America/New_York'))::date::text,
       null, rl.delta, rl.created_at
  from public.reward_log rl
  join public.chores ch on ch.id = rl.chore_id
  join public.households h on h.id = ch.household_id
 where rl.reason = 'chore' and rl.deleted_at is null and rl.created_at > now() - interval '14 days'
on conflict do nothing;

-- ── 3. THE rule for checking a chore off ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.chore_mark_apply(p_household uuid, p_chore uuid, p_member uuid, p_day date, p_op text, p_at timestamptz)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ch public.chores;
  v_kid boolean;
  v_key text;
  v_points int := 0;
  v_id uuid;
begin
  select * into v_ch from public.chores where id = p_chore and household_id = p_household and deleted_at is null;
  if not found or p_member is null or p_day is null then
    return 'invalid';
  end if;
  v_kid := exists (select 1 from public.children c where c.id = p_member and c.household_id = p_household);
  if not v_kid and not exists (select 1 from public.people pe where pe.id = p_member and pe.household_id = p_household) then
    return 'invalid';
  end if;
  -- Theirs to do? ("anyone" with nobody listed = the whole family)
  if not (p_member = any (v_ch.assignee_ids)
          or (v_ch.assign_mode = 'anyone' and coalesce(array_length(v_ch.assignee_ids, 1), 0) = 0)) then
    return 'invalid';
  end if;
  -- "Anyone" and turn-taking chores are done once a day; "each" once per person a day.
  v_key := case when v_ch.assign_mode in ('anyone', 'rotate') then p_chore::text || ':' || p_day::text
                else p_chore::text || ':' || p_member::text || ':' || p_day::text end;
  if v_kid then
    v_points := greatest(0, coalesce(v_ch.points, 0));
  end if;
  insert into public.chore_completions (household_id, chore_id, member_id, day, claim_key, client_op_id, points, created_at)
  values (p_household, p_chore, p_member, p_day, v_key, p_op, v_points, coalesce(p_at, now()))
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    return 'already';
  end if;
  if v_kid and v_points > 0 then
    insert into public.reward_log (child_id, delta, reason, chore_id, client_op_id, created_at)
    values (p_member, v_points, 'chore', p_chore, p_op, coalesce(p_at, now()))
    on conflict (client_op_id) do nothing;
    if found then
      insert into public.rewards (child_id, points_total) values (p_member, 0) on conflict (child_id) do nothing;
      update public.rewards set points_total = points_total + v_points where child_id = p_member;
    end if;
  end if;
  return 'done';
end $function$;
revoke all on function public.chore_mark_apply(uuid, uuid, uuid, date, text, timestamptz) from public, anon, authenticated;

-- The phone: tick or untick a chore for anyone in the family.
CREATE OR REPLACE FUNCTION public.rpc_mark_chore(p_chore uuid, p_member uuid, p_day date, p_done boolean DEFAULT true)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_hh uuid;
  v_c public.chore_completions;
begin
  select household_id into v_hh from public.chores where id = p_chore;
  if v_hh is null or not (public.household_is_mine(v_hh) or public.is_admin()) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_done then
    return public.chore_mark_apply(v_hh, p_chore, p_member, p_day, null, now());
  end if;
  select * into v_c from public.chore_completions
   where chore_id = p_chore and member_id = p_member and day = p_day and deleted_at is null
   limit 1;
  if not found then
    return 'none';
  end if;
  update public.chore_completions set deleted_at = now(), client_op_id = null where id = v_c.id;
  if v_c.points > 0 then
    -- Its stars come back off: the ledger entry is retired (so the walls' recent-completions feed
    -- drops the checkmark too) and its one-award-a-day key is freed so doing it again earns again.
    update public.reward_log
       set deleted_at = now(),
           client_op_id = case when client_op_id is null then null
                               else client_op_id || ':undone:' || extract(epoch from clock_timestamp())::bigint end
     where id = (select rl.id from public.reward_log rl
                  where rl.child_id = p_member and rl.chore_id = p_chore and rl.reason = 'chore' and rl.deleted_at is null
                    and (rl.client_op_id = v_c.client_op_id or rl.created_at = v_c.created_at)
                  order by rl.created_at desc limit 1);
    update public.rewards set points_total = greatest(0, points_total - v_c.points), updated_at = now() where child_id = p_member;
  end if;
  return 'undone';
end $function$;
revoke all on function public.rpc_mark_chore(uuid, uuid, date, boolean) from public, anon;
grant execute on function public.rpc_mark_chore(uuid, uuid, date, boolean) to authenticated;

-- ── 4. Walls push marks for anyone ────────────────────────────────────────────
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
  v_tz text;
  v_day date;
  v_at timestamptz;
begin
  select household_id into v_household from public.device_pairings
  where device_secret = p_secret and status = 'paired' limit 1;
  if not found then
    raise exception 'unauthorized_device' using errcode = 'P0001';
  end if;
  select coalesce(nullif(h.settings ->> 'timezone', ''), 'America/New_York') into v_tz from public.households h where h.id = v_household;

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
          v_day := (coalesce((v_item ->> 'created_at')::timestamptz, now()) at time zone v_tz)::date;
          insert into public.chore_completions (household_id, chore_id, member_id, day, claim_key, points, created_at)
          values (v_household, v_chore, v_child, v_day, v_chore::text || ':' || v_child::text || ':' || v_day::text, v_points,
                  coalesce((v_item ->> 'created_at')::timestamptz, now()))
          on conflict do nothing;
        end if;
      end if;
    exception when others then
      v_failed := v_failed || to_jsonb(coalesce(v_item ->> 'op_id', ''));
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'chore_marks', '[]'::jsonb)) loop
    begin
      v_at := coalesce((v_item ->> 'created_at')::timestamptz, now());
      continue when v_at > v_future;
      v_day := (v_item ->> 'day')::date;
      continue when v_day is null or abs(v_day - (v_at at time zone v_tz)::date) > 1;
      if public.chore_mark_apply(v_household, (v_item ->> 'chore_id')::uuid, (v_item ->> 'member_id')::uuid, v_day,
                                 nullif(v_item ->> 'op_id', ''), v_at) in ('done', 'already') then
        v_applied := v_applied + 1;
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
    'accepts', jsonb_build_array('check_ins', 'completions', 'chore_dones', 'chore_marks', 'person_completions', 'med_logs',
                                 'skill_progress', 'redemptions', 'list_ops:add', 'list_ops:check', 'requests'),
    -- Ids (op_id / client_id / id) of items that hit an error and were skipped.
    'failed', (select coalesce(jsonb_agg(f), '[]'::jsonb) from jsonb_array_elements(v_failed) f where f <> '""'::jsonb),
    'server_time', now()
  );
end;
$function$;

-- ── 5. Snapshot: every chore of the family + recent marks ─────────────────────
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
    'chores', coalesce((select jsonb_agg(to_jsonb(ch) order by ch.sort_order) from public.chores ch where ch.household_id = p_household and ((p_since is null and ch.deleted_at is null) or (p_since is not null and ch.updated_at > p_since))), '[]'::jsonb),
    'chore_completions', coalesce((select jsonb_agg(jsonb_build_object('id', cc.id, 'chore_id', cc.chore_id, 'member_id', cc.member_id, 'day', cc.day, 'points', cc.points, 'created_at', cc.created_at, 'deleted_at', cc.deleted_at) order by cc.created_at) from public.chore_completions cc where cc.household_id = p_household and cc.day >= current_date - 9 and ((p_since is null and cc.deleted_at is null) or (p_since is not null and cc.updated_at > p_since))), '[]'::jsonb),
    'medications', coalesce((select jsonb_agg(to_jsonb(md) order by md.sort_order) from public.medications md join public.children c on c.id = md.child_id where c.household_id = p_household and ((p_since is null and md.deleted_at is null) or (p_since is not null and md.updated_at > p_since))), '[]'::jsonb),
    'medication_logs', coalesce((select jsonb_agg(to_jsonb(ml)) from public.medication_logs ml join public.children c on c.id = ml.child_id where c.household_id = p_household and ml.dose_date >= (current_date - 1) and (p_since is null or ml.created_at > p_since)), '[]'::jsonb),
    'skill_progress', coalesce((select jsonb_agg(to_jsonb(sp)) from public.skill_progress sp join public.children c on c.id = sp.child_id where c.household_id = p_household and (p_since is null or sp.updated_at > p_since)), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(to_jsonb(rw)) from public.rewards rw join public.children c on c.id = rw.child_id where c.household_id = p_household and (p_since is null or rw.updated_at > p_since)), '[]'::jsonb),
    'calm_tools', coalesce((select jsonb_agg(to_jsonb(ct) order by ct.sort_order) from public.calm_tools ct where ct.household_id = p_household and ((p_since is null and ct.deleted_at is null) or (p_since is not null and ct.updated_at > p_since))), '[]'::jsonb),
    'house_rules', coalesce((select jsonb_agg(to_jsonb(hr) order by hr.sort_order) from public.house_rules hr where hr.household_id = p_household and ((p_since is null and hr.deleted_at is null) or (p_since is not null and hr.updated_at > p_since))), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(
        case when cs.id is not null and (not cs.show_on_wall or cs.deleted_at is not null)
             then (to_jsonb(e) - 'ext_hash' - 'remote_etag' - 'push_state' - 'google_event_id') || jsonb_build_object('deleted_at', coalesce(e.deleted_at, now()))
             when cs.busy_only
             then (to_jsonb(e) - 'ext_hash' - 'remote_etag' - 'push_state' - 'google_event_id') || jsonb_build_object('is_private', true)
             else to_jsonb(e) - 'ext_hash' - 'remote_etag' - 'push_state' - 'google_event_id' end
        order by e.starts_at)
      from public.events e left join public.calendar_sources cs on cs.id = e.source_id
      where e.household_id = p_household and (
        (p_since is null and e.deleted_at is null
          and (cs.id is null or (cs.show_on_wall and cs.deleted_at is null))
          and (
            (e.rrule is not null and e.recurrence_parent_id is null and (e.series_until is null or e.series_until >= now() - interval '30 days') and e.starts_at <= now() + interval '400 days')
         or (coalesce(e.ends_at, e.starts_at) >= now() - interval '30 days' and e.starts_at <= now() + interval '400 days')
         or (e.is_countdown and e.starts_at >= now() - interval '1 day')
        ))
        or (p_since is not null and e.updated_at > p_since))), '[]'::jsonb),
    'calendar_sources', coalesce((select jsonb_agg(jsonb_build_object('id', cs.id, 'name', cs.name, 'kind', cs.kind, 'color', cs.color, 'busy_only', cs.busy_only) order by cs.sort_order, cs.created_at) from public.calendar_sources cs where cs.household_id = p_household and cs.deleted_at is null and cs.show_on_wall), '[]'::jsonb),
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

-- ── 6. Removing a kid keeps shared chores ─────────────────────────────────────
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
  update public.routines
     set assigned_child_ids = array_remove(assigned_child_ids, p_child)
   where household_id = v_household and assigned_child_ids @> array[p_child];
  delete from public.events
   where household_id = v_household and assignee_ids = array[p_child];
  update public.events
     set assignee_ids = array_remove(assignee_ids, p_child)
   where household_id = v_household and assignee_ids @> array[p_child];
  -- Their own chores go; shared ones just lose them.
  -- (soft: the stars ledger still points at them)
  update public.chores set deleted_at = now()
   where household_id = v_household and deleted_at is null
     and (assignee_ids = array[p_child] or (child_id = p_child and coalesce(array_length(assignee_ids, 1), 0) <= 1));
  update public.chores
     set assignee_ids = array_remove(assignee_ids, p_child)
   where household_id = v_household and assignee_ids @> array[p_child] and deleted_at is null;
  delete from public.chore_completions where household_id = v_household and member_id = p_child;
  insert into public.kiosk_deletions (household_id, entity, entity_id)
  values (v_household, 'child', p_child);
  delete from public.children where id = p_child;
end;
$function$;
