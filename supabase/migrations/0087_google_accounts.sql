-- Harbor 3 · P2b-2 — Google Calendar, rebuilt on calendar sources (replaces google_calendar).
--
--   calendar_accounts        — one per connected Google account (a family can connect several:
--                              each parent's). Family members see the email + health.
--   calendar_account_secrets — its OAuth tokens. RLS on with NO policies: service role only.
--   calendar_sources         — each Google calendar the family picked is a source of an account
--                              (`external_id` = Google's calendar id; read_only = view-only there).
--   events.push_state        — 'pending' = a family change Google hasn't heard about yet.
--   events.remote_etag       — the Google version we last saw (edits PATCH with If-Match).
--   events_push_mark()       — any family edit of an event that lives in a writable Google
--                              calendar marks it pending; the server pushes it (the cron retries).
--   calendar_sources_apply() — a source's color / people follow its Google/ICS events (never an
--                              event made in Harbor); removing a source keeps Harbor's own events
--                              (they just leave that calendar) and removes the rest.
--   calendar_ingest() v2     — per-source read-only, Google's own instance ids, cancellations,
--                              Harbor-id relink (no duplicates after a reconnect), merges skipped
--                              dates on incremental syncs, and never overwrites a change that's
--                              still on its way to Google.
--   calendar_push_results()  — the pusher's bookkeeping in one muted call.
--   kiosk_snapshot()         — "busy only" is applied on the way to the wall (an event's own
--                              privacy is never rewritten), sync bookkeeping is stripped.

-- ── 1. Accounts ───────────────────────────────────────────────────────────────
create table if not exists public.calendar_accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  provider text not null default 'google' check (provider in ('google')),
  email text not null,
  health text not null default 'ok' check (health in ('ok', 'auth_needed')),
  last_error text,
  connected_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_accounts_uniq unique (household_id, provider, email)
);
alter table public.calendar_accounts enable row level security;
drop policy if exists calendar_accounts_rw on public.calendar_accounts;
create policy calendar_accounts_rw on public.calendar_accounts for all
  using ((select public.is_admin()) or public.household_is_mine(household_id))
  with check ((select public.is_admin()) or public.household_is_mine(household_id));
drop trigger if exists set_updated_at on public.calendar_accounts;
create trigger set_updated_at before update on public.calendar_accounts
  for each row execute function public.set_updated_at();

create table if not exists public.calendar_account_secrets (
  account_id uuid primary key references public.calendar_accounts(id) on delete cascade,
  access_token text,
  refresh_token text,
  token_expiry timestamptz,
  scope text,
  updated_at timestamptz not null default now()
);
alter table public.calendar_account_secrets enable row level security; -- no policies: service role only
revoke all on public.calendar_account_secrets from anon, authenticated;

-- ── 2. A Google calendar is a source of its account ───────────────────────────
alter table public.calendar_sources
  add column if not exists account_id uuid references public.calendar_accounts(id) on delete set null;
create unique index if not exists calendar_sources_account_cal_uniq on public.calendar_sources (account_id, external_id)
  where account_id is not null and deleted_at is null;
alter table public.calendar_secrets add column if not exists full_synced_at timestamptz;

-- ── 3. Events: changes on their way to Google ─────────────────────────────────
alter table public.events
  add column if not exists push_state text,
  add column if not exists remote_etag text;
alter table public.events drop constraint if exists events_push_state_check;
alter table public.events add constraint events_push_state_check check (push_state is null or push_state = 'pending');
create index if not exists events_push_pending_idx on public.events (source_id) where push_state is not null;

CREATE OR REPLACE FUNCTION public.events_push_mark()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_kind text;
  v_ro boolean;
begin
  -- A calendar sync writes Google's own version — that's not a family change to send back.
  if coalesce(current_setting('harbor.calendar_ingest', true), '') = 'on' then
    return new;
  end if;
  if new.source_id is null then
    new.push_state := null;
    return new;
  end if;
  select kind, read_only into v_kind, v_ro from public.calendar_sources where id = new.source_id;
  if v_kind is distinct from 'google' or coalesce(v_ro, true) then
    return new;
  end if;
  -- Only what Google keeps counts (who it's for, emoji, countdown… are Harbor's own).
  if tg_op = 'UPDATE' and
     (new.title, new.location, new.notes, new.starts_at, new.ends_at, new.all_day, new.rrule, new.exdates,
      new.tzid, new.is_private, new.deleted_at, new.source_id, new.recurrence_parent_id, new.recurrence_date)
     is not distinct from
     (old.title, old.location, old.notes, old.starts_at, old.ends_at, old.all_day, old.rrule, old.exdates,
      old.tzid, old.is_private, old.deleted_at, old.source_id, old.recurrence_parent_id, old.recurrence_date) then
    return new;
  end if;
  new.push_state := 'pending';
  return new;
end $function$;
revoke all on function public.events_push_mark() from public, anon, authenticated;

drop trigger if exists events_push_mark on public.events;
create trigger events_push_mark before insert or update on public.events
  for each row execute function public.events_push_mark();

-- ── 4. A source's settings flow to the events that came from it ───────────────
CREATE OR REPLACE FUNCTION public.calendar_sources_apply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_prev text := coalesce(current_setting('harbor.mute_broadcast', true), '');
  v_prev_ingest text := coalesce(current_setting('harbor.calendar_ingest', true), '');
begin
  if new.color is not distinct from old.color
     and new.default_assignee_ids is not distinct from old.default_assignee_ids
     and new.busy_only is not distinct from old.busy_only
     and new.show_on_wall is not distinct from old.show_on_wall
     and new.deleted_at is not distinct from old.deleted_at then
    return null;
  end if;
  perform set_config('harbor.mute_broadcast', 'on', true);
  perform set_config('harbor.calendar_ingest', 'on', true); -- bookkeeping, not a change for Google
  if new.deleted_at is not null and old.deleted_at is null then
    -- Events made in Harbor just leave that calendar; everything that came from it goes.
    update public.events
       set source_id = null, external_uid = null, remote_etag = null, push_state = null, read_only = false, updated_at = now()
     where source_id = new.id and origin = 'harbor';
    update public.events set deleted_at = now(), updated_at = now() where source_id = new.id and deleted_at is null;
  else
    -- Touch every event so a wall's next delta pull carries the change (visibility, busy-only).
    update public.events
       set color = case when origin = 'harbor' then color else new.color end,
           assignee_ids = case
             when origin <> 'harbor' and assignee_ids is not distinct from old.default_assignee_ids then new.default_assignee_ids
             else assignee_ids end,
           updated_at = now()
     where source_id = new.id;
  end if;
  perform set_config('harbor.calendar_ingest', v_prev_ingest, true);
  perform set_config('harbor.mute_broadcast', v_prev, true);
  perform public.kiosk_nudge(new.household_id);
  return null;
end $function$;
revoke all on function public.calendar_sources_apply() from public, anon, authenticated;

-- ── 5. Ingest v2 (server only) ────────────────────────────────────────────────
-- p_rows:   [{ uid, title, location?, notes?, starts_at, ends_at?, all_day, rrule?, exdates?: [YYYY-MM-DD],
--             exdates_merge?: bool, tzid?, private?, hash, etag?, harbor_id?,
--             recurrence_id?: YYYY-MM-DD, parent_uid? }]
--           A row with recurrence_id is one moved date of a series: Google names its series in
--           parent_uid and keeps its own uid; an ICS feed reuses the series' uid (stored uid@date).
-- p_cancel: [{ uid, parent_uid?, date? }] — events (or single dates of a series) that are gone.
-- p_full:   rows of this source missing from p_rows go (ICS: every fetch is the whole feed).
drop function if exists public.calendar_ingest(uuid, jsonb, boolean);
CREATE OR REPLACE FUNCTION public.calendar_ingest(p_source uuid, p_rows jsonb, p_full boolean DEFAULT true, p_cancel jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_src public.calendar_sources;
  v_row jsonb;
  v_uids text[] := '{}';
  v_uid text;
  v_parent uuid;
  v_hid uuid;
  v_changed int := 0;
  v_removed int := 0;
  v_n int;
begin
  select * into v_src from public.calendar_sources where id = p_source and deleted_at is null;
  if not found then
    raise exception 'unknown_source' using errcode = 'P0001';
  end if;
  perform set_config('harbor.mute_broadcast', 'on', true);
  perform set_config('harbor.calendar_ingest', 'on', true);

  -- Series and one-offs.
  for v_row in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) where coalesce(value ->> 'recurrence_id', '') = '' loop
    v_uid := v_row ->> 'uid';
    continue when coalesce(v_uid, '') = '';
    v_uids := v_uids || v_uid;
    -- An event Harbor put in this calendar (its id rides along in Google) is linked back, not
    -- copied — e.g. after a reconnect.
    if coalesce(v_row ->> 'harbor_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_hid := (v_row ->> 'harbor_id')::uuid;
      update public.events set source_id = p_source, external_uid = v_uid
       where id = v_hid and household_id = v_src.household_id and origin = 'harbor'
         and (source_id is null or source_id = p_source)
         and external_uid is distinct from v_uid
         and not exists (select 1 from public.events x where x.source_id = p_source and x.external_uid = v_uid);
    end if;
    insert into public.events as ev
      (household_id, source_id, external_uid, origin, read_only, title, location, notes, starts_at, ends_at,
       all_day, rrule, exdates, tzid, assignee_ids, is_private, color, ext_hash, remote_etag)
    values
      (v_src.household_id, p_source, v_uid, v_src.kind, v_src.read_only,
       left(coalesce(nullif(v_row ->> 'title', ''), 'Busy'), 200), left(v_row ->> 'location', 300), left(v_row ->> 'notes', 4000),
       (v_row ->> 'starts_at')::timestamptz, nullif(v_row ->> 'ends_at', '')::timestamptz,
       coalesce((v_row ->> 'all_day')::boolean, false), nullif(v_row ->> 'rrule', ''),
       coalesce((select array_agg(distinct x::date order by x::date) from jsonb_array_elements_text(coalesce(v_row -> 'exdates', '[]'::jsonb)) as x), '{}'),
       nullif(v_row ->> 'tzid', ''), v_src.default_assignee_ids,
       coalesce((v_row ->> 'private')::boolean, false), v_src.color, v_row ->> 'hash', nullif(v_row ->> 'etag', ''))
    on conflict (source_id, external_uid) where source_id is not null and external_uid is not null
    do update set
      title = excluded.title, location = excluded.location, notes = excluded.notes,
      starts_at = excluded.starts_at, ends_at = excluded.ends_at, all_day = excluded.all_day,
      rrule = excluded.rrule,
      -- An incremental Google sync doesn't repeat a series' cancelled dates — keep the ones we know.
      exdates = case when coalesce((v_row ->> 'exdates_merge')::boolean, false)
                     then (select coalesce(array_agg(distinct d order by d), '{}') from unnest(ev.exdates || excluded.exdates) as d)
                     else excluded.exdates end,
      tzid = excluded.tzid, is_private = excluded.is_private, ext_hash = excluded.ext_hash,
      remote_etag = excluded.remote_etag, deleted_at = null
    where ev.push_state is null and (ev.ext_hash is distinct from excluded.ext_hash or ev.deleted_at is not null);
    get diagnostics v_n = row_count;
    v_changed := v_changed + v_n;
  end loop;

  -- Single dates of a series that were moved or changed.
  for v_row in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) where coalesce(value ->> 'recurrence_id', '') <> '' loop
    if coalesce(v_row ->> 'parent_uid', '') <> '' then
      select id into v_parent from public.events
       where source_id = p_source and external_uid = v_row ->> 'parent_uid' and deleted_at is null;
      v_uid := v_row ->> 'uid';
    else
      select id into v_parent from public.events
       where source_id = p_source and external_uid = v_row ->> 'uid' and deleted_at is null;
      v_uid := (v_row ->> 'uid') || '@' || (v_row ->> 'recurrence_id');
    end if;
    continue when v_parent is null or coalesce(v_uid, '') = '';
    v_uids := v_uids || v_uid;
    insert into public.events as ev
      (household_id, source_id, external_uid, origin, read_only, title, location, notes, starts_at, ends_at,
       all_day, tzid, assignee_ids, is_private, color, ext_hash, remote_etag, recurrence_parent_id, recurrence_date)
    values
      (v_src.household_id, p_source, v_uid, v_src.kind, v_src.read_only,
       left(coalesce(nullif(v_row ->> 'title', ''), 'Busy'), 200), left(v_row ->> 'location', 300), left(v_row ->> 'notes', 4000),
       (v_row ->> 'starts_at')::timestamptz, nullif(v_row ->> 'ends_at', '')::timestamptz,
       coalesce((v_row ->> 'all_day')::boolean, false), nullif(v_row ->> 'tzid', ''), v_src.default_assignee_ids,
       coalesce((v_row ->> 'private')::boolean, false), v_src.color, v_row ->> 'hash', nullif(v_row ->> 'etag', ''),
       v_parent, (v_row ->> 'recurrence_id')::date)
    on conflict (source_id, external_uid) where source_id is not null and external_uid is not null
    do update set
      title = excluded.title, location = excluded.location, notes = excluded.notes,
      starts_at = excluded.starts_at, ends_at = excluded.ends_at, all_day = excluded.all_day,
      tzid = excluded.tzid, is_private = excluded.is_private, ext_hash = excluded.ext_hash,
      remote_etag = excluded.remote_etag,
      recurrence_parent_id = excluded.recurrence_parent_id, recurrence_date = excluded.recurrence_date, deleted_at = null
    where ev.push_state is null and (ev.ext_hash is distinct from excluded.ext_hash or ev.deleted_at is not null);
    get diagnostics v_n = row_count;
    v_changed := v_changed + v_n;
  end loop;

  -- Gone: whole events (with their moved dates) or single dates of a series.
  for v_row in select value from jsonb_array_elements(coalesce(p_cancel, '[]'::jsonb)) loop
    v_uid := v_row ->> 'uid';
    continue when coalesce(v_uid, '') = '';
    if coalesce(v_row ->> 'parent_uid', '') <> '' and coalesce(v_row ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then
      update public.events
         set exdates = (select coalesce(array_agg(distinct d order by d), '{}') from unnest(exdates || array[(v_row ->> 'date')::date]) as d)
       where source_id = p_source and external_uid = v_row ->> 'parent_uid' and push_state is null
         and not ((v_row ->> 'date')::date = any (exdates));
      get diagnostics v_n = row_count;
      v_changed := v_changed + v_n;
    end if;
    update public.events set deleted_at = now()
     where source_id = p_source and deleted_at is null and push_state is null
       and (external_uid = v_uid
            or (coalesce(v_row ->> 'parent_uid', '') = ''
                and recurrence_parent_id in (select x.id from public.events x where x.source_id = p_source and x.external_uid = v_uid)));
    get diagnostics v_n = row_count;
    v_removed := v_removed + v_n;
  end loop;

  if p_full then
    update public.events set deleted_at = now()
     where source_id = p_source and deleted_at is null and push_state is null
       and external_uid is not null and not (external_uid = any (v_uids));
    get diagnostics v_n = row_count;
    v_removed := v_removed + v_n;
  end if;

  update public.calendar_sources
     set event_count = (select count(*) from public.events where source_id = p_source and deleted_at is null),
         last_synced_at = now(), health = 'ok', last_error = null
   where id = p_source;
  perform set_config('harbor.calendar_ingest', '', true);
  perform set_config('harbor.mute_broadcast', '', true);
  if v_changed + v_removed > 0 then
    perform public.kiosk_nudge(v_src.household_id);
  end if;
  return jsonb_build_object('changed', v_changed, 'removed', v_removed);
end $function$;
revoke all on function public.calendar_ingest(uuid, jsonb, boolean, jsonb) from public, anon, authenticated;

-- ── 6. The pusher's bookkeeping (server only) ─────────────────────────────────
-- p_results: [{ id, uid?, etag?, clear_link?: bool, keep_pending?: bool }] — each event's Google
-- link after a push (keep_pending = it couldn't go yet; try again next pass).
-- Muted: walls don't need Google's ids, and these writes are never a change to push again.
CREATE OR REPLACE FUNCTION public.calendar_push_results(p_household uuid, p_results jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_row jsonb;
  v_n int := 0;
  v_c int;
begin
  perform set_config('harbor.mute_broadcast', 'on', true);
  perform set_config('harbor.calendar_ingest', 'on', true);
  for v_row in select value from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    continue when coalesce(v_row ->> 'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
    update public.events
       set external_uid = case when coalesce((v_row ->> 'clear_link')::boolean, false) then null
                               else coalesce(nullif(v_row ->> 'uid', ''), external_uid) end,
           remote_etag = case when coalesce((v_row ->> 'clear_link')::boolean, false) then null
                              else coalesce(nullif(v_row ->> 'etag', ''), remote_etag) end,
           push_state = case when coalesce((v_row ->> 'keep_pending')::boolean, false) then push_state else null end
     where id = (v_row ->> 'id')::uuid and household_id = p_household;
    get diagnostics v_c = row_count;
    v_n := v_n + v_c;
  end loop;
  perform set_config('harbor.calendar_ingest', '', true);
  perform set_config('harbor.mute_broadcast', '', true);
  return v_n;
end $function$;
revoke all on function public.calendar_push_results(uuid, jsonb) from public, anon, authenticated;

-- ── 7. Snapshot: busy-only applied on the way to the wall ─────────────────────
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
