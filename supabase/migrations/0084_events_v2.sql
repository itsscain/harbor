-- Harbor 3 · P2a — events v2: an event is for PEOPLE (any mix of kids and grown-ups), repeats
-- with a real RFC 5545 rule, can skip or change single dates, and carries notes + privacy.
--
--   assignee_ids  uuid[]  — the members it's for (kids and/or people); empty = the whole family
--   rrule         text    — RFC 5545 RRULE ("FREQ=WEEKLY;BYDAY=MO,WE"), expanded on device
--   exdates       date[]  — skipped dates of a series (family-tz local dates)
--   recurrence_parent_id + recurrence_date — an edited single occurrence ("this event only")
--   tzid          text    — the zone the times were written in (null = the family's zone)
--   series_until  timestamptz — derived from UNTIL (null = open-ended), for snapshot windowing
--   notes, is_private
--
-- Old walls and old writers keep working: the `events_compat` trigger mirrors child_id ↔
-- assignee_ids and recurrence_rule ↔ rrule (recurrence_rule only ever holds the legacy words —
-- never RRULE text). Deleting a child no longer cascades away events other people share.

-- ── 1. Columns ────────────────────────────────────────────────────────────────
alter table public.events
  add column if not exists assignee_ids uuid[] not null default '{}',
  add column if not exists notes text,
  add column if not exists is_private boolean not null default false,
  add column if not exists rrule text,
  add column if not exists exdates date[] not null default '{}',
  add column if not exists tzid text,
  add column if not exists series_until timestamptz,
  add column if not exists recurrence_parent_id uuid references public.events(id) on delete cascade,
  add column if not exists recurrence_date date;

create index if not exists events_assignees_gin on public.events using gin (assignee_ids);
create index if not exists events_recurrence_parent_idx on public.events (recurrence_parent_id)
  where recurrence_parent_id is not null;
create unique index if not exists events_override_uniq on public.events (recurrence_parent_id, recurrence_date)
  where recurrence_parent_id is not null and deleted_at is null;

-- A child's deletion must not take shared events with it (hard_delete_child handles theirs).
alter table public.events drop constraint if exists events_child_id_fkey;
alter table public.events add constraint events_child_id_fkey
  foreign key (child_id) references public.children(id) on delete set null;

-- ── 2. Repeat-rule helpers (pure) ─────────────────────────────────────────────
-- The legacy words the old wall understands → an RRULE.
CREATE OR REPLACE FUNCTION public.legacy_to_rrule(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p is null or btrim(p) = '' then null
    when lower(btrim(p)) = 'daily' then 'FREQ=DAILY'
    when lower(btrim(p)) = 'weekdays' then 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
    when lower(btrim(p)) = 'weekly' then 'FREQ=WEEKLY'
    when lower(btrim(p)) = 'monthly' then 'FREQ=MONTHLY'
    when lower(btrim(p)) = 'yearly' then 'FREQ=YEARLY'
    when lower(btrim(p)) like 'weekly:%' then (
      select 'FREQ=WEEKLY;BYDAY=' || string_agg((array['SU','MO','TU','WE','TH','FR','SA'])[d::int + 1], ',' order by d::int)
      from unnest(string_to_array(substr(lower(btrim(p)), 8), ',')) as d
      where btrim(d) ~ '^[0-6]$'
    )
    else null
  end;
$function$;

-- An RRULE → the closest legacy word for old walls, or null when they can't show it.
CREATE OR REPLACE FUNCTION public.rrule_to_legacy(p text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  kv text;
  parts jsonb := '{}'::jsonb;
  freq text;
  byday text[];
  nums int[];
  d text;
begin
  if p is null or btrim(p) = '' then return null; end if;
  foreach kv in array string_to_array(upper(regexp_replace(btrim(p), '^RRULE:', '', 'i')), ';') loop
    if position('=' in kv) > 1 then
      parts := parts || jsonb_build_object(split_part(kv, '=', 1), split_part(kv, '=', 2));
    end if;
  end loop;
  freq := parts ->> 'FREQ';
  if coalesce(nullif(parts ->> 'INTERVAL', ''), '1') <> '1' then return null; end if;
  if parts ? 'BYSETPOS' or parts ? 'BYMONTH' then return null; end if;
  if freq = 'DAILY' and not parts ? 'BYDAY' then return 'daily'; end if;
  if freq = 'WEEKLY' then
    if not parts ? 'BYDAY' then return 'weekly'; end if;
    byday := string_to_array(parts ->> 'BYDAY', ',');
    foreach d in array byday loop
      if d !~ '^(SU|MO|TU|WE|TH|FR|SA)$' then return null; end if;   -- ordinals (2TU) are monthly-only
      nums := nums || (array_position(array['SU','MO','TU','WE','TH','FR','SA'], d) - 1);
    end loop;
    if nums @> array[1,2,3,4,5] and array_length(nums, 1) = 5 then return 'weekdays'; end if;
    return 'weekly:' || array_to_string(array(select distinct x from unnest(nums) x order by x), ',');
  end if;
  if freq = 'MONTHLY' and not parts ? 'BYDAY' and not parts ? 'BYMONTHDAY' then return 'monthly'; end if;
  return null;
end $function$;

-- The end of a series from its UNTIL (COUNT-limited / open-ended series → null).
CREATE OR REPLACE FUNCTION public.rrule_until(p text)
 RETURNS timestamptz
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  m text[];
begin
  if p is null then return null; end if;
  m := regexp_match(upper(p), 'UNTIL=(\d{8})(T(\d{6})Z?)?');
  if m is null then return null; end if;
  if m[3] is null then
    -- A date-only UNTIL is the whole of that day, wherever the family is.
    return (to_date(m[1], 'YYYYMMDD') + 1)::timestamp at time zone 'UTC' + interval '14 hours';
  end if;
  return to_timestamp(m[1] || m[3], 'YYYYMMDDHH24MISS') at time zone 'UTC';
exception when others then
  return null;
end $function$;

-- ── 3. Backfill (before the trigger exists; muted so walls get one refresh, not thousands) ──
do $$
begin
  perform set_config('harbor.mute_broadcast', 'on', true);
  update public.events
     set assignee_ids = array[child_id]
   where child_id is not null and assignee_ids = '{}';
  update public.events
     set rrule = public.legacy_to_rrule(recurrence_rule)
   where recurrence_rule is not null and btrim(recurrence_rule) <> '' and rrule is null;
  update public.events
     set series_until = public.rrule_until(rrule)
   where rrule is not null;
end $$;

-- ── 4. Compatibility trigger ──────────────────────────────────────────────────
-- SECURITY DEFINER so the member check sees the family's kids/people whoever writes (RLS on
-- events already limits WHICH rows a writer can touch; this only reads ids of that row's family).
CREATE OR REPLACE FUNCTION public.events_compat()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_kids uuid[];
begin
  -- Who it's for. A legacy writer only sets child_id; a Harbor 3 writer sets assignee_ids.
  if tg_op = 'INSERT' then
    if coalesce(cardinality(new.assignee_ids), 0) = 0 and new.child_id is not null then
      new.assignee_ids := array[new.child_id];
    end if;
  elsif new.assignee_ids is distinct from old.assignee_ids then
    null; -- assignees lead; child_id follows below
  elsif new.child_id is distinct from old.child_id then
    new.assignee_ids := array_remove(coalesce(new.assignee_ids, '{}'), old.child_id);
    if new.child_id is not null then
      new.assignee_ids := new.assignee_ids || new.child_id;
    end if;
  end if;

  -- Only real members of this family, each once, in the order given.
  new.assignee_ids := coalesce(array(
    select a.id from unnest(coalesce(new.assignee_ids, '{}')) with ordinality as a(id, i)
     where exists (select 1 from public.children c where c.id = a.id and c.household_id = new.household_id)
        or exists (select 1 from public.people p where p.id = a.id and p.household_id = new.household_id)
     group by a.id order by min(a.i)
  ), '{}');

  -- child_id = the first assigned kid (old walls color and filter by it).
  select array_agg(c.id order by c.sort_order, c.id) into v_kids
    from public.children c where c.id = any(new.assignee_ids);
  if new.child_id is null or not (new.child_id = any(coalesce(v_kids, '{}'))) then
    new.child_id := v_kids[1];
  end if;

  -- Repeats: rrule leads; recurrence_rule keeps only the legacy words old walls understand.
  if tg_op = 'INSERT' then
    if new.rrule is not null and btrim(new.rrule) <> '' then
      new.recurrence_rule := public.rrule_to_legacy(new.rrule);
    else
      new.rrule := public.legacy_to_rrule(new.recurrence_rule);
    end if;
  elsif new.rrule is distinct from old.rrule then
    new.recurrence_rule := public.rrule_to_legacy(new.rrule);
  elsif new.recurrence_rule is distinct from old.recurrence_rule then
    new.rrule := public.legacy_to_rrule(new.recurrence_rule);
  end if;
  if new.rrule is not null and btrim(new.rrule) = '' then new.rrule := null; end if;
  new.series_until := public.rrule_until(new.rrule);
  return new;
end $function$;
revoke all on function public.events_compat() from public, anon, authenticated;

drop trigger if exists events_compat on public.events;
create trigger events_compat
  before insert or update on public.events
  for each row execute function public.events_compat();

-- ── 5. A child's deletion: their own events go, shared ones just lose them ─────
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
  -- Events only for this child go with them; events shared with others stay, minus them.
  delete from public.events
   where household_id = v_household and assignee_ids = array[p_child];
  update public.events
     set assignee_ids = array_remove(assignee_ids, p_child)
   where household_id = v_household and assignee_ids @> array[p_child];
  insert into public.kiosk_deletions (household_id, entity, entity_id)
  values (v_household, 'child', p_child);
  delete from public.children where id = p_child;
end;
$function$;

-- ── 6. Snapshot: a bounded event window (−30 … +400 days) ──────────────────────
-- Full pulls carry series still running, overrides and one-offs in the window, and countdowns;
-- delta pulls carry every changed row (deleted ones too, so the wall drops them).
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
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.starts_at) from public.events e where e.household_id = p_household and (
        (p_since is null and e.deleted_at is null and (
            (e.rrule is not null and e.recurrence_parent_id is null and (e.series_until is null or e.series_until >= now() - interval '30 days') and e.starts_at <= now() + interval '400 days')
         or (coalesce(e.ends_at, e.starts_at) >= now() - interval '30 days' and e.starts_at <= now() + interval '400 days')
         or (e.is_countdown and e.starts_at >= now() - interval '1 day')
        ))
        or (p_since is not null and e.updated_at > p_since))), '[]'::jsonb),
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

-- One refresh nudge per family whose events were backfilled.
do $$
declare h uuid;
begin
  for h in select distinct household_id from public.events where rrule is not null or cardinality(assignee_ids) > 0 loop
    perform public.kiosk_nudge(h);
  end loop;
end $$;
