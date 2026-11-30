-- Harbor 3 · P2b — calendars from outside Harbor: Apple iCloud, Outlook, school and team
-- calendars by subscription link (ICS), read-only on the wall. (Google moves onto this model
-- next.)
--
--   calendar_sources  — one per subscribed calendar: name, color, who it's for, shown on the wall
--                       or not, "busy only" (names hidden), health. Family members can read/edit.
--   calendar_secrets  — the feed link (it can embed a private token) + fetch/sync state. RLS on with
--                       NO policies: only the server's service role ever reads it.
--   events            — source_id / external_uid / origin / read_only / ext_hash (provenance).
--   calendar_ingest() — the server's bulk upsert for one source (muted, one nudge at the end).
-- The wall never receives events of a hidden or removed calendar (snapshot filter + tombstones).

-- ── 1. Sources ────────────────────────────────────────────────────────────────
create table if not exists public.calendar_sources (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  kind text not null check (kind in ('ics', 'google')),
  name text not null,
  color text,
  default_assignee_ids uuid[] not null default '{}',
  show_on_wall boolean not null default true,
  busy_only boolean not null default false,
  read_only boolean not null default true,
  health text not null default 'pending' check (health in ('pending', 'ok', 'error', 'auth_needed')),
  last_error text,
  last_synced_at timestamptz,
  event_count int not null default 0,
  external_id text,
  sort_order int not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists calendar_sources_household_idx on public.calendar_sources (household_id) where deleted_at is null;
alter table public.calendar_sources enable row level security;
drop policy if exists calendar_sources_rw on public.calendar_sources;
create policy calendar_sources_rw on public.calendar_sources for all
  using ((select public.is_admin()) or public.household_is_mine(household_id))
  with check ((select public.is_admin()) or public.household_is_mine(household_id));

drop trigger if exists set_updated_at on public.calendar_sources;
create trigger set_updated_at before update on public.calendar_sources
  for each row execute function public.set_updated_at();

create table if not exists public.calendar_secrets (
  source_id uuid primary key references public.calendar_sources(id) on delete cascade,
  url text,
  etag text,
  last_modified text,
  content_hash text,
  sync_token text,
  lease_until timestamptz,
  fail_count int not null default 0,
  next_attempt_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.calendar_secrets enable row level security; -- no policies: service role only
revoke all on public.calendar_secrets from anon, authenticated;

-- ── 2. Event provenance ───────────────────────────────────────────────────────
alter table public.events
  add column if not exists source_id uuid references public.calendar_sources(id) on delete cascade,
  add column if not exists external_uid text,
  add column if not exists origin text not null default 'harbor',
  add column if not exists read_only boolean not null default false,
  add column if not exists ext_hash text;
create unique index if not exists events_source_uid_uniq on public.events (source_id, external_uid)
  where source_id is not null and external_uid is not null;
create index if not exists events_source_idx on public.events (source_id) where source_id is not null;

-- ── 3. Walls hear about source changes too ────────────────────────────────────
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
             'learn_profiles','learn_assignments','learn_results','calendar_sources') then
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

drop trigger if exists kiosk_broadcast_t on public.calendar_sources;
create trigger kiosk_broadcast_t after insert or update or delete on public.calendar_sources
  for each row execute function public.kiosk_broadcast();

-- ── 4. A source's settings flow to its events ─────────────────────────────────
-- Color, who it's for, busy-only and wall visibility are the source's — its events follow (and
-- are touched, so a wall's next delta pull carries the change: a hidden calendar arrives as
-- tombstones). Removing a source removes its events.
CREATE OR REPLACE FUNCTION public.calendar_sources_apply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_prev text := coalesce(current_setting('harbor.mute_broadcast', true), '');
begin
  if new.color is not distinct from old.color
     and new.default_assignee_ids is not distinct from old.default_assignee_ids
     and new.busy_only is not distinct from old.busy_only
     and new.show_on_wall is not distinct from old.show_on_wall
     and new.deleted_at is not distinct from old.deleted_at then
    return null;
  end if;
  perform set_config('harbor.mute_broadcast', 'on', true);
  if new.deleted_at is not null and old.deleted_at is null then
    update public.events set deleted_at = now() where source_id = new.id and deleted_at is null;
  else
    update public.events
       set color = new.color,
           assignee_ids = new.default_assignee_ids,
           is_private = new.busy_only,
           updated_at = now()
     where source_id = new.id;
  end if;
  perform set_config('harbor.mute_broadcast', v_prev, true);
  perform public.kiosk_nudge(new.household_id);
  return null;
end $function$;
revoke all on function public.calendar_sources_apply() from public, anon, authenticated;

drop trigger if exists calendar_sources_apply on public.calendar_sources;
create trigger calendar_sources_apply after update on public.calendar_sources
  for each row execute function public.calendar_sources_apply();

-- ── 5. Ingest (server only) ───────────────────────────────────────────────────
-- p_rows: [{ uid, recurrence_id?, title, location?, notes?, starts_at, ends_at?, all_day, rrule?,
--            exdates?: [YYYY-MM-DD], tzid?, private?, hash }]. Masters/one-offs first, then the
-- moved dates that point at them. With p_full, rows of this source missing from the feed go.
CREATE OR REPLACE FUNCTION public.calendar_ingest(p_source uuid, p_rows jsonb, p_full boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_src public.calendar_sources;
  v_row jsonb;
  v_uids text[] := '{}';
  v_parent uuid;
  v_changed int := 0;
  v_removed int := 0;
  v_n int;
begin
  select * into v_src from public.calendar_sources where id = p_source and deleted_at is null;
  if not found then
    raise exception 'unknown_source' using errcode = 'P0001';
  end if;
  perform set_config('harbor.mute_broadcast', 'on', true);

  for v_row in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) where coalesce(value ->> 'recurrence_id', '') = '' loop
    v_uids := v_uids || (v_row ->> 'uid');
    insert into public.events as ev
      (household_id, source_id, external_uid, origin, read_only, title, location, notes, starts_at, ends_at,
       all_day, rrule, exdates, tzid, assignee_ids, is_private, color, ext_hash)
    values
      (v_src.household_id, p_source, v_row ->> 'uid', v_src.kind, true,
       left(coalesce(nullif(v_row ->> 'title', ''), 'Busy'), 200), left(v_row ->> 'location', 300), left(v_row ->> 'notes', 4000),
       (v_row ->> 'starts_at')::timestamptz, nullif(v_row ->> 'ends_at', '')::timestamptz,
       coalesce((v_row ->> 'all_day')::boolean, false), nullif(v_row ->> 'rrule', ''),
       coalesce((select array_agg(x::date) from jsonb_array_elements_text(coalesce(v_row -> 'exdates', '[]'::jsonb)) as x), '{}'),
       nullif(v_row ->> 'tzid', ''), v_src.default_assignee_ids,
       v_src.busy_only or coalesce((v_row ->> 'private')::boolean, false), v_src.color, v_row ->> 'hash')
    on conflict (source_id, external_uid) where source_id is not null and external_uid is not null
    do update set
      title = excluded.title, location = excluded.location, notes = excluded.notes,
      starts_at = excluded.starts_at, ends_at = excluded.ends_at, all_day = excluded.all_day,
      rrule = excluded.rrule, exdates = excluded.exdates, tzid = excluded.tzid,
      is_private = excluded.is_private, ext_hash = excluded.ext_hash, deleted_at = null
    where ev.ext_hash is distinct from excluded.ext_hash or ev.deleted_at is not null;
    get diagnostics v_n = row_count;
    v_changed := v_changed + v_n;
  end loop;

  for v_row in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) where coalesce(value ->> 'recurrence_id', '') <> '' loop
    select id into v_parent from public.events
     where source_id = p_source and external_uid = v_row ->> 'uid' and deleted_at is null;
    continue when v_parent is null;
    v_uids := v_uids || ((v_row ->> 'uid') || '@' || (v_row ->> 'recurrence_id'));
    insert into public.events as ev
      (household_id, source_id, external_uid, origin, read_only, title, location, notes, starts_at, ends_at,
       all_day, tzid, assignee_ids, is_private, color, ext_hash, recurrence_parent_id, recurrence_date)
    values
      (v_src.household_id, p_source, (v_row ->> 'uid') || '@' || (v_row ->> 'recurrence_id'), v_src.kind, true,
       left(coalesce(nullif(v_row ->> 'title', ''), 'Busy'), 200), left(v_row ->> 'location', 300), left(v_row ->> 'notes', 4000),
       (v_row ->> 'starts_at')::timestamptz, nullif(v_row ->> 'ends_at', '')::timestamptz,
       coalesce((v_row ->> 'all_day')::boolean, false), nullif(v_row ->> 'tzid', ''), v_src.default_assignee_ids,
       v_src.busy_only or coalesce((v_row ->> 'private')::boolean, false), v_src.color, v_row ->> 'hash',
       v_parent, (v_row ->> 'recurrence_id')::date)
    on conflict (source_id, external_uid) where source_id is not null and external_uid is not null
    do update set
      title = excluded.title, location = excluded.location, notes = excluded.notes,
      starts_at = excluded.starts_at, ends_at = excluded.ends_at, all_day = excluded.all_day,
      tzid = excluded.tzid, is_private = excluded.is_private, ext_hash = excluded.ext_hash,
      recurrence_parent_id = excluded.recurrence_parent_id, recurrence_date = excluded.recurrence_date, deleted_at = null
    where ev.ext_hash is distinct from excluded.ext_hash or ev.deleted_at is not null;
    get diagnostics v_n = row_count;
    v_changed := v_changed + v_n;
  end loop;

  if p_full then
    update public.events set deleted_at = now()
     where source_id = p_source and deleted_at is null and not (external_uid = any (v_uids));
    get diagnostics v_removed = row_count;
  end if;

  update public.calendar_sources
     set event_count = (select count(*) from public.events where source_id = p_source and deleted_at is null),
         last_synced_at = now(), health = 'ok', last_error = null
   where id = p_source;
  perform set_config('harbor.mute_broadcast', '', true);
  if v_changed + v_removed > 0 then
    perform public.kiosk_nudge(v_src.household_id);
  end if;
  return jsonb_build_object('changed', v_changed, 'removed', v_removed);
end $function$;
revoke all on function public.calendar_ingest(uuid, jsonb, boolean) from public, anon, authenticated;

-- ── 6. Snapshot: hidden calendars never reach the wall ────────────────────────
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
    'events', coalesce((select jsonb_agg(
        case when cs.id is not null and (not cs.show_on_wall or cs.deleted_at is not null)
             then (to_jsonb(e) - 'ext_hash') || jsonb_build_object('deleted_at', coalesce(e.deleted_at, now()))
             else to_jsonb(e) - 'ext_hash' end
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
