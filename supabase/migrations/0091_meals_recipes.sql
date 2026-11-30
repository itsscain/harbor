-- Harbor 3 · P4b — meals with recipes. A family keeps its recipes (ingredients, steps, a link) and
-- plans breakfast / lunch / dinner / snacks on any day; a meal can point at a recipe and name who's
-- cooking. The wall shows the week and a recipe card whose ingredients go onto Groceries in a tap
-- (the existing list_ops add — no new push category).
--
--   recipes            — title, emoji, ingredients (jsonb array of lines), steps, notes, link,
--                        servings, minutes. Synced to walls (snapshot.recipes).
--   meals.recipe_id    — the recipe (SET NULL if it goes).
--   meals.cook_ids     — who's cooking (kids and/or grown-ups).

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  emoji text,
  ingredients jsonb not null default '[]'::jsonb,
  steps text,
  notes text,
  source_url text,
  servings int,
  minutes int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint recipes_ingredients_array check (jsonb_typeof(ingredients) = 'array')
);
create index if not exists recipes_household_idx on public.recipes (household_id) where deleted_at is null;
alter table public.recipes enable row level security;
drop policy if exists recipes_rw on public.recipes;
create policy recipes_rw on public.recipes for all
  using ((select public.is_admin()) or public.household_is_mine(household_id))
  with check ((select public.is_admin()) or public.household_is_mine(household_id));
drop trigger if exists set_updated_at on public.recipes;
create trigger set_updated_at before update on public.recipes
  for each row execute function public.set_updated_at();

alter table public.meals
  add column if not exists recipe_id uuid references public.recipes(id) on delete set null,
  add column if not exists cook_ids uuid[] not null default '{}';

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
             'chore_completions','lists','recipes') then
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

drop trigger if exists kiosk_broadcast_t on public.recipes;
create trigger kiosk_broadcast_t after insert or update or delete on public.recipes
  for each row execute function public.kiosk_broadcast();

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
    'lists', coalesce((select jsonb_agg(to_jsonb(ls) order by ls.sort_order, ls.created_at) from public.lists ls where ls.household_id = p_household and ((p_since is null and ls.deleted_at is null) or (p_since is not null and ls.updated_at > p_since))), '[]'::jsonb),
    'list_items', coalesce((select jsonb_agg(to_jsonb(li) order by li.sort_order) from public.list_items li where li.household_id = p_household and ((p_since is null and li.deleted_at is null) or (p_since is not null and li.updated_at > p_since))), '[]'::jsonb),
    'wall_messages', coalesce((select jsonb_agg(to_jsonb(wm) order by wm.created_at) from public.wall_messages wm where wm.household_id = p_household and ((p_since is null and wm.deleted_at is null) or (p_since is not null and wm.updated_at > p_since))), '[]'::jsonb),
    'wall_commands', coalesce((select jsonb_agg(to_jsonb(wc) order by wc.created_at) from public.wall_commands wc where wc.household_id = p_household and wc.expires_at > now()), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(to_jsonb(rq) order by rq.created_at desc) from public.requests rq where rq.household_id = p_household and (rq.status = 'pending' or rq.decided_at > now() - interval '15 minutes')), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(to_jsonb(rm) order by rm.due_date) from public.reminders rm where rm.household_id = p_household and ((p_since is null and rm.deleted_at is null) or (p_since is not null and rm.updated_at > p_since))), '[]'::jsonb),
    'meals', coalesce((select jsonb_agg(to_jsonb(m) order by m.date, m.sort_order) from public.meals m where m.household_id = p_household and ((p_since is null and m.deleted_at is null) or (p_since is not null and m.updated_at > p_since))), '[]'::jsonb),
    'recipes', coalesce((select jsonb_agg(to_jsonb(rc) order by rc.title) from public.recipes rc where rc.household_id = p_household and ((p_since is null and rc.deleted_at is null) or (p_since is not null and rc.updated_at > p_since))), '[]'::jsonb),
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
