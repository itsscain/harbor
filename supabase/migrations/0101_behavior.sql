-- 0101 — the behavior hub: levels of slip, consequences Harbor issues, and a kid's day as a score.
--
-- A slip was a record (0100). This makes it a plan: a family says ONCE what a slip sets off
-- (households.settings.discipline, written and explained by lib/discipline.ts) and the database
-- does the same thing every time, whoever logs the slip and wherever. Everything issued is
-- small, has an end the kid can see and a way to end it sooner, is written down in
-- `consequences`, and can be taken back by a grown-up. Off unless a family switches it on.
-- `day_grades` keeps each kid's day as a score that is only ever earned (lib/grade.ts).

-- ── 1. Levels of slip ─────────────────────────────────────────────────────────────────────
-- 1 small (forgot it, left it undone) · 2 a rule (broke a house rule) · 3 serious (hurting
-- someone, breaking things on purpose, lying, leaving without telling). A named slip carries its
-- own level; an ordinary house rule logged as a slip is level 2.
alter table public.slips add column if not exists level smallint not null default 1 constraint slips_level_check check (level between 1 and 3);
alter table public.house_rules add column if not exists level smallint constraint house_rules_level_check check (level is null or level between 1 and 3);

-- ── 2. What a slip set off ────────────────────────────────────────────────────────────────
-- Every consequence Harbor issues is written down here, so a kid can see what a slip cost, a
-- grown-up can see what was issued and why, and any one of them can be taken back.
--   stars   it cost this many stars (`back` = how many came back for making it right fast)
--   job     a make-up job: a one-off chore for today (ref_id = the chore)
--   bin     a thing in the bin for a short while (ref_id = the bin item)
--   ground  grounded until the next morning (ref_id = the grounding)
--   calm    a calm-down break was started on their screen (ref_id = the corner)
-- `rung` is the slip of the day that set it off (null = the slip's own, 0 = a serious slip's).
create table if not exists public.consequences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  slip_id uuid references public.slips(id) on delete set null,
  kind text not null constraint consequences_kind_check check (kind in ('stars', 'job', 'bin', 'ground', 'calm')),
  stars int not null default 0 constraint consequences_stars_check check (stars >= 0),
  back int not null default 0 constraint consequences_back_check check (back >= 0),
  label text not null constraint consequences_label_check check (char_length(label) between 1 and 120),
  ref_id uuid,
  rung int,
  day date not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index if not exists consequences_child_day_idx on public.consequences (child_id, day);
create index if not exists consequences_slip_idx on public.consequences (slip_id);
create index if not exists consequences_household_idx on public.consequences (household_id, created_at desc);
alter table public.consequences enable row level security;
create policy consequences_read on public.consequences for select
  using ((select public.is_admin()) or public.household_is_mine(household_id));

-- ── 3. A kid's day, scored ────────────────────────────────────────────────────────────────
-- One row per kid and family day, written by the pulse: in the evening (when the day's stars are
-- given) and again as the day ends (`final`). Points are only ever EARNED: `doing` = routine
-- steps and chores done, of those that came due; `behavior` = the parts of the day that went
-- clean (a slip takes some of its part, less once it's made right). lib/grade.ts holds the rule;
-- `line` is the kid's own good-day line that day and `level` what the day reached.
create table if not exists public.day_grades (
  child_id uuid not null references public.children(id) on delete cascade,
  day date not null,
  household_id uuid not null references public.households(id) on delete cascade,
  pct smallint not null constraint day_grades_pct_check check (pct between 0 and 100),
  doing smallint constraint day_grades_doing_check check (doing is null or doing between 0 and 100),
  behavior smallint constraint day_grades_behavior_check check (behavior is null or behavior between 0 and 100),
  done int not null default 0,
  due int not null default 0,
  clean numeric(3,1) not null default 0,
  parts smallint not null default 0,
  slips int not null default 0,
  fixed int not null default 0,
  line smallint not null default 70,
  level text constraint day_grades_level_check check (level is null or level in ('great', 'good', 'close')),
  stars int not null default 0,
  final boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (child_id, day)
);
create index if not exists day_grades_household_idx on public.day_grades (household_id, day desc);
alter table public.day_grades enable row level security;
create policy day_grades_read on public.day_grades for select
  using ((select public.is_admin()) or public.household_is_mine(household_id));
create or replace trigger set_updated_at before update on public.day_grades
  for each row execute function public.set_updated_at();

-- ── 4. Taking one consequence back ────────────────────────────────────────────────────────
create or replace function public.consequence_undo(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  c public.consequences%rowtype;
  v_back int;
begin
  select * into c from public.consequences where id = p_id and undone_at is null for update;
  if not found then
    return false;
  end if;
  if c.kind = 'stars' then
    v_back := greatest(0, c.stars - c.back);
    if v_back > 0 then
      insert into public.reward_log (child_id, delta, reason, client_op_id)
      values (c.child_id, v_back, 'slip_back', 'slipundo:' || c.id::text)
      on conflict (client_op_id) do nothing;
      if found then
        insert into public.rewards (child_id, points_total) values (c.child_id, 0) on conflict (child_id) do nothing;
        update public.rewards set points_total = points_total + v_back, updated_at = now() where child_id = c.child_id;
      end if;
    end if;
  elsif c.kind = 'job' then
    update public.chores set deleted_at = now() where id = c.ref_id and deleted_at is null;
  elsif c.kind = 'bin' then
    update public.bin_items set returned_at = now(), returned_how = 'grownup' where id = c.ref_id and returned_at is null and deleted_at is null;
  elsif c.kind = 'ground' then
    update public.groundings set status = 'ended' where id = c.ref_id and status = 'active';
  elsif c.kind = 'calm' then
    update public.corners set status = 'ended', ended_at = now() where id = c.ref_id and status = 'active';
  end if;
  update public.consequences set undone_at = now() where id = c.id;
  return true;
end $function$;
revoke all on function public.consequence_undo(uuid) from public, anon, authenticated;
grant execute on function public.consequence_undo(uuid) to service_role;

-- A grown-up of the family takes one back.
create or replace function public.rpc_undo_consequence(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare v_household uuid;
begin
  select household_id into v_household from public.consequences where id = p_id;
  if v_household is null or not public.household_is_mine(v_household) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return public.consequence_undo(p_id);
end $function$;
revoke all on function public.rpc_undo_consequence(uuid) from public, anon;
grant execute on function public.rpc_undo_consequence(uuid) to authenticated;

-- ── 5. Taking stars for a slip ────────────────────────────────────────────────────────────
-- Inside the day's limits: never below zero, never more in a day than the family's cap, and never
-- more than a third of what this kid usually earns in a day (a kid who hasn't been earning has
-- nothing taken: rewards come first). Nothing is taken from a kid younger than the plan's age
-- (7 unless the family says otherwise). Returns what was taken.
create or replace function public.slip_charge(p_slip uuid, p_stars int, p_key text)
returns int
language plpgsql
security definer
set search_path to ''
as $function$
declare
  p public.slips%rowtype;
  s jsonb;
  d jsonb;
  tz text;
  v_today date;
  v_birthday date;
  v_from int;
  v_cost int;
  v_cap int;
  v_lost int;
  v_pts int;
  v_earned numeric;
begin
  select * into p from public.slips where id = p_slip and deleted_at is null;
  if not found or coalesce(p_stars, 0) <= 0 then
    return 0;
  end if;
  select h.settings into s from public.households h where h.id = p.household_id;
  d := coalesce(s -> 'discipline', '{}'::jsonb);
  tz := coalesce(nullif(s ->> 'timezone', ''), 'America/New_York');
  v_today := (now() at time zone tz)::date;
  v_from := case when (d ->> 'from') ~ '^\d{1,2}$' then least(12, greatest(4, (d ->> 'from')::int)) else 7 end;
  select c.birthday into v_birthday from public.children c where c.id = p.child_id;
  if v_birthday is not null and extract(year from age(v_today, v_birthday)) < v_from then
    return 0;
  end if;
  select coalesce(sum(rl.delta), 0) into v_earned from public.reward_log rl
   where rl.child_id = p.child_id and rl.delta > 0 and rl.deleted_at is null and rl.created_at > now() - interval '14 days';
  v_cap := floor(v_earned / 14.0 / 3)::int;
  if (d ->> 'cap') ~ '^\d{1,3}$' then
    v_cap := least(v_cap, (d ->> 'cap')::int);
  end if;
  select coalesce(sum(c.stars - c.back), 0) into v_lost from public.consequences c
   where c.child_id = p.child_id and c.day = v_today and c.kind = 'stars' and c.undone_at is null;
  v_pts := coalesce((select points_total from public.rewards where child_id = p.child_id), 0);
  v_cost := least(least(50, p_stars), greatest(0, v_cap - v_lost), v_pts);
  if v_cost <= 0 then
    return 0;
  end if;
  insert into public.reward_log (child_id, delta, reason, client_op_id)
  values (p.child_id, -v_cost, 'slip', p_key || ':' || p.id::text)
  on conflict (client_op_id) do nothing;
  if not found then
    return 0;
  end if;
  update public.rewards set points_total = greatest(0, points_total - v_cost), updated_at = now() where child_id = p.child_id;
  insert into public.consequences (household_id, child_id, slip_id, kind, stars, label, day)
  values (p.household_id, p.child_id, p.id, 'stars', v_cost, v_cost::text || case when v_cost = 1 then ' star' else ' stars' end, v_today);
  return v_cost;
end $function$;
revoke all on function public.slip_charge(uuid, int, text) from public, anon, authenticated;
grant execute on function public.slip_charge(uuid, int, text) to service_role;

-- ── 6. One short consequence ──────────────────────────────────────────────────────────────
-- calm    a calm-down break on their screen: five minutes, less for the very young
-- job     a make-up job for today, from the family's list (one a day; ended by doing it)
-- bin     the first of their things, put away: until the next morning from 8, a few hours under 8;
--         it comes back sooner once everything is made right. One clock at a time. Nothing of
--         theirs to put away: a make-up job instead.
-- ground  grounded until the next morning (nothing is added to a grounding that's on)
-- A make-up job and grounding are for kids of the plan's age and up (7 unless the family says).
-- Every one has an end the kid can see and a way to end it sooner. Returns its id, or null when
-- there was nothing to issue.
create or replace function public.consequence_issue(p_slip uuid, p_do text, p_rung int)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  p public.slips%rowtype;
  s jsonb;
  d jsonb;
  tz text;
  v_today date;
  v_birthday date;
  v_set jsonb;
  v_age int;
  v_from int;
  v_do text := p_do;
  v_until time := time '07:00';
  v_ends timestamptz;
  v_ref uuid;
  v_id uuid;
  v_thing jsonb;
  v_jobs jsonb;
  v_job jsonb;
begin
  select * into p from public.slips where id = p_slip and deleted_at is null;
  if not found then
    return null;
  end if;
  select h.settings into s from public.households h where h.id = p.household_id;
  d := coalesce(s -> 'discipline', '{}'::jsonb);
  tz := coalesce(nullif(s ->> 'timezone', ''), 'America/New_York');
  v_today := (now() at time zone tz)::date;
  select c.birthday, c.settings into v_birthday, v_set from public.children c where c.id = p.child_id;
  v_age := case when v_birthday is null then null else extract(year from age(v_today, v_birthday))::int end;
  if (d ->> 'until') ~ '^\d{1,2}:\d{2}$' then
    v_until := (d ->> 'until')::time;
  end if;
  v_ends := ((v_today + 1) + v_until) at time zone tz;
  v_from := case when (d ->> 'from') ~ '^\d{1,2}$' then least(12, greatest(4, (d ->> 'from')::int)) else 7 end;

  if v_do = 'calm' then
    begin
      insert into public.corners (household_id, child_id, reason, duration_minutes, status, plan)
      values (p.household_id, p.child_id, left(p.label, 80), least(5, greatest(2, coalesce(v_age, 5))), 'active',
              jsonb_build_object('steps', jsonb_build_array('Take five slow breaths.', 'Let your body get still.', 'Think of one thing you can do to make it right.'),
                                 'encouragement', 'Everyone has hard moments. You can start again.'))
      returning id into v_ref;
    exception when unique_violation then
      return null;   -- a calm-down is already running
    end;
    insert into public.consequences (household_id, child_id, slip_id, kind, label, ref_id, rung, day)
    values (p.household_id, p.child_id, p.id, 'calm', 'A calm-down break', v_ref, p_rung, v_today)
    returning id into v_id;
    return v_id;
  end if;

  if v_do = 'bin' then
    -- (A thing whose time has come is back, whether or not the pulse has said so yet.)
    update public.bin_items set returned_at = now(), returned_how = 'time'
     where child_id = p.child_id and returned_at is null and deleted_at is null and ends_at <= now();
    if exists (select 1 from public.bin_items b where b.child_id = p.child_id and b.returned_at is null and b.deleted_at is null) then
      return null;
    end if;
    select t into v_thing
      from jsonb_array_elements(case when jsonb_typeof(v_set -> 'things') = 'array' then v_set -> 'things' else '[]'::jsonb end) with ordinality as x(t, i)
     where coalesce(t ->> 'name', '') <> ''
     order by i limit 1;
    if v_thing is null then
      v_do := 'job';
    else
      if v_age is not null and v_age < 8 then
        v_ends := least(v_ends, now() + interval '3 hours');
      end if;
      insert into public.bin_items (household_id, child_id, name, emoji, ends_at, early_on_fix)
      values (p.household_id, p.child_id, left(v_thing ->> 'name', 40), nullif(v_thing ->> 'pic', ''), v_ends, true)
      returning id into v_ref;
      insert into public.consequences (household_id, child_id, slip_id, kind, label, ref_id, rung, day)
      values (p.household_id, p.child_id, p.id, 'bin',
              left(v_thing ->> 'name', 40) || ' in the bin until ' || case when (v_ends at time zone tz)::date > v_today then 'tomorrow at ' else '' end || to_char(v_ends at time zone tz, 'FMHH12:MI AM'),
              v_ref, p_rung, v_today)
      returning id into v_id;
      return v_id;
    end if;
  end if;

  if v_age is not null and v_age < v_from then
    return null;
  end if;

  if v_do = 'ground' then
    update public.groundings set status = 'ended'
     where child_id = p.child_id and status = 'active' and ends_at is not null and ends_at <= now();
    begin
      insert into public.groundings (household_id, child_id, reason, started_on, ends_on, ends_at, pause_rewards, pause_screen_time, pause_fun, status)
      values (p.household_id, p.child_id, left(p.label, 80), v_today, null, v_ends, true, true, true, 'active')
      returning id into v_ref;
    exception when unique_violation then
      return null;
    end;
    insert into public.consequences (household_id, child_id, slip_id, kind, label, ref_id, rung, day)
    values (p.household_id, p.child_id, p.id, 'ground', 'Grounded until tomorrow at ' || to_char(v_ends at time zone tz, 'FMHH12:MI AM'), v_ref, p_rung, v_today)
    returning id into v_id;
    return v_id;
  end if;

  if v_do = 'job' then
    if exists (select 1 from public.consequences c where c.child_id = p.child_id and c.day = v_today and c.kind = 'job' and c.undone_at is null) then
      return null;
    end if;
    v_jobs := case when jsonb_typeof(d -> 'jobs') = 'array' and jsonb_array_length(d -> 'jobs') > 0 then d -> 'jobs' else '[{"title":"A job a grown-up picks"}]'::jsonb end;
    -- The job they were given longest ago (so the list goes round).
    select j into v_job
      from jsonb_array_elements(v_jobs) with ordinality as x(j, i)
     where coalesce(j ->> 'title', '') <> ''
     order by (select max(c.created_at) from public.consequences c where c.child_id = p.child_id and c.kind = 'job' and c.label = 'A make-up job: ' || left(j ->> 'title', 60)) asc nulls first, i
     limit 1;
    if v_job is null then
      return null;
    end if;
    -- (No stars for it, and a grown-up says when it's done.)
    insert into public.chores (household_id, title, icon, points, assignee_ids, assign_mode, due_date, active, sort_order, requires_approval)
    values (p.household_id, left(v_job ->> 'title', 60), nullif(v_job ->> 'icon', ''), 0, array[p.child_id], 'each', v_today, true, 900, true)
    returning id into v_ref;
    insert into public.consequences (household_id, child_id, slip_id, kind, label, ref_id, rung, day)
    values (p.household_id, p.child_id, p.id, 'job', 'A make-up job: ' || left(v_job ->> 'title', 60), v_ref, p_rung, v_today)
    returning id into v_id;
    return v_id;
  end if;
  return null;
end $function$;
revoke all on function public.consequence_issue(uuid, text, int) from public, anon, authenticated;
grant execute on function public.consequence_issue(uuid, text, int) to service_role;

-- A grown-up gives one by hand (the family's plan is set to ask first, or they just decide to).
create or replace function public.rpc_issue_consequence(p_slip uuid, p_do text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_household uuid;
  v_child uuid;
  v_n int;
begin
  select household_id, child_id into v_household, v_child from public.slips where id = p_slip and deleted_at is null;
  if v_household is null or not public.household_is_mine(v_household) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_do not in ('calm', 'job', 'bin', 'ground') then
    return null;
  end if;
  select count(*) into v_n from public.slips x where x.child_id = v_child and x.deleted_at is null and x.happened_at > now() - interval '16 hours';
  return public.consequence_issue(p_slip, p_do, v_n);
end $function$;
revoke all on function public.rpc_issue_consequence(uuid, text) from public, anon;
grant execute on function public.rpc_issue_consequence(uuid, text) to authenticated;

-- ── 7. What logging a slip sets off ───────────────────────────────────────────────────────
-- From the family's own plan (households.settings.discipline; lib/discipline.ts writes and
-- explains it). Off unless a family switches it on. The same thing every time, whoever logs the
-- slip and wherever (phone or wall):
--   · a RULE slip costs its stars now; a SERIOUS one costs more, and has one short consequence
--     of its own at once. A SMALL one (forgot it, left it undone) costs nothing now: making it
--     right is the consequence (slips_left_undone charges for one still undone in the evening).
--   · the day's ladder, when the family has it run by itself: at the Nth slip today, one short
--     consequence. Three rungs at most.
-- A slip that arrives late (logged for an earlier day) sets nothing off.
create or replace function public.slip_discipline(p public.slips)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  s jsonb;
  d jsonb;
  tz text;
  v_today date;
  n int;
  r record;
begin
  select h.settings into s from public.households h where h.id = p.household_id;
  d := s -> 'discipline';
  if d is null or (d ->> 'on') is distinct from 'true' then
    return;
  end if;
  tz := coalesce(nullif(s ->> 'timezone', ''), 'America/New_York');
  v_today := (now() at time zone tz)::date;
  if (p.happened_at at time zone tz)::date <> v_today then
    return;
  end if;

  if p.level = 2 and (d -> 'stars' ->> 'rule') ~ '^\d{1,2}$' then
    perform public.slip_charge(p.id, (d -> 'stars' ->> 'rule')::int, 'slip');
  elsif p.level = 3 and (d -> 'stars' ->> 'serious') ~ '^\d{1,2}$' then
    perform public.slip_charge(p.id, (d -> 'stars' ->> 'serious')::int, 'slip');
  end if;

  if (d ->> 'ladder') = 'auto' then
    select count(*) into n from public.slips x
     where x.child_id = p.child_id and x.deleted_at is null and (x.happened_at at time zone tz)::date = v_today;
    for r in
      select q.e ->> 'do' as what
        from (select e, i from jsonb_array_elements(case when jsonb_typeof(d -> 'rungs') = 'array' then d -> 'rungs' else '[]'::jsonb end) with ordinality as x(e, i) order by i limit 3) q
       where (q.e ->> 'at') ~ '^\d+$' and (q.e ->> 'at')::int = n
    loop
      perform public.consequence_issue(p.id, r.what, n);
    end loop;
  end if;

  if p.level = 3 and coalesce(d ->> 'serious', '') <> '' then
    perform public.consequence_issue(p.id, d ->> 'serious', 0);
  end if;
end $function$;
revoke all on function public.slip_discipline(public.slips) from public, anon, authenticated;

-- Logging a slip sets it off. (It must never cost anyone the slip itself.)
create or replace function public.slips_discipline_i()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  begin
    perform public.slip_discipline(new);
  exception when others then
    raise warning 'slip_discipline: %', sqlerrm;
  end;
  return null;
end $function$;
revoke all on function public.slips_discipline_i() from public, anon, authenticated;
create or replace trigger slips_discipline_t after insert on public.slips
  for each row execute function public.slips_discipline_i();

-- A small slip still not made right when the evening comes costs its stars then: leaving it is
-- a choice, forgetting it wasn't. The pulse calls this once per kid at the day's check.
create or replace function public.slips_left_undone(p_child uuid, p_day date)
returns int
language plpgsql
security definer
set search_path to ''
as $function$
declare
  s jsonb;
  d jsonb;
  tz text;
  r record;
  v_sum int := 0;
begin
  select h.settings into s from public.households h join public.children c on c.household_id = h.id where c.id = p_child;
  d := s -> 'discipline';
  if d is null or (d ->> 'on') is distinct from 'true' or not coalesce((d -> 'stars' ->> 'undone') ~ '^\d{1,2}$', false) then
    return 0;
  end if;
  tz := coalesce(nullif(s ->> 'timezone', ''), 'America/New_York');
  for r in
    select x.id from public.slips x
     where x.child_id = p_child and x.deleted_at is null and x.level = 1 and x.fix is not null and x.fixed_at is null
       and (x.happened_at at time zone tz)::date = p_day
     order by x.happened_at
  loop
    v_sum := v_sum + public.slip_charge(r.id, (d -> 'stars' ->> 'undone')::int, 'undone');
  end loop;
  return v_sum;
end $function$;
revoke all on function public.slips_left_undone(uuid, date) from public, anon, authenticated;
grant execute on function public.slips_left_undone(uuid, date) to service_role;

-- Made right fast: half of what it cost comes back (rounded up; never a serious one's).
-- "Not yet": what came back goes again. Removed: everything it set off is undone.
create or replace function public.slips_discipline_u()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  d jsonb;
  v_fast int;
  c record;
  v_n int;
begin
  begin
    if old.deleted_at is null and new.deleted_at is not null then
      for c in select id from public.consequences where slip_id = new.id and undone_at is null loop
        perform public.consequence_undo(c.id);
      end loop;
      return null;
    end if;
    select h.settings -> 'discipline' into d from public.households h where h.id = new.household_id;
    v_fast := case when (d ->> 'fast') ~ '^\d+$' then least(120, (d ->> 'fast')::int) else 0 end;
    if old.fixed_at is null and new.fixed_at is not null then
      if v_fast > 0 and new.level < 3 and new.fixed_at <= new.happened_at + make_interval(mins => v_fast) then
        for c in select * from public.consequences where slip_id = new.id and kind = 'stars' and undone_at is null loop
          v_n := ceil(c.stars / 2.0)::int - c.back;
          if v_n > 0 then
            insert into public.reward_log (child_id, delta, reason, client_op_id)
            values (new.child_id, v_n, 'slip_back', 'slipback:' || c.id::text || ':' || (extract(epoch from clock_timestamp()) * 1000)::bigint::text)
            on conflict (client_op_id) do nothing;
            if found then
              insert into public.rewards (child_id, points_total) values (new.child_id, 0) on conflict (child_id) do nothing;
              update public.rewards set points_total = points_total + v_n, updated_at = now() where child_id = new.child_id;
              update public.consequences set back = back + v_n where id = c.id;
            end if;
          end if;
        end loop;
      end if;
    elsif old.fixed_at is not null and new.fixed_at is null then
      for c in select * from public.consequences where slip_id = new.id and kind = 'stars' and undone_at is null and back > 0 loop
        insert into public.reward_log (child_id, delta, reason, client_op_id)
        values (new.child_id, -c.back, 'slip', 'slipagain:' || c.id::text || ':' || (extract(epoch from clock_timestamp()) * 1000)::bigint::text)
        on conflict (client_op_id) do nothing;
        if found then
          update public.rewards set points_total = greatest(0, points_total - c.back), updated_at = now() where child_id = new.child_id;
          update public.consequences set back = 0 where id = c.id;
        end if;
      end loop;
    end if;
  exception when others then
    raise warning 'slips_discipline_u: %', sqlerrm;
  end;
  return null;
end $function$;
revoke all on function public.slips_discipline_u() from public, anon, authenticated;
create or replace trigger slips_discipline_u_t after update on public.slips
  for each row when (new.fixed_at is distinct from old.fixed_at or new.deleted_at is distinct from old.deleted_at)
  execute function public.slips_discipline_u();

-- ── 8. A wall-logged slip carries its level ───────────────────────────────────────────────
create or replace function public.slip_apply(p_household uuid, p_item jsonb)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_op text := p_item ->> 'op';
  v_id uuid := nullif(p_item ->> 'id', '')::uuid;
  v_child uuid;
  v_at timestamptz := least(coalesce((p_item ->> 'created_at')::timestamptz, now()), now());
  v_rule public.house_rules%rowtype;
begin
  if v_op = 'fix' then
    update public.slips
       set fixed_at = v_at, fixed_by = 'kid'
     where id = v_id and household_id = p_household and deleted_at is null and fixed_at is null and fix is not null;
    return true;
  elsif v_op = 'add' then
    v_child := (p_item ->> 'child_id')::uuid;
    if not exists (select 1 from public.children c where c.id = v_child and c.household_id = p_household and c.deleted_at is null) then
      return false;
    end if;
    if (select count(*) from public.slips s where s.child_id = v_child and s.deleted_at is null and s.happened_at > now() - interval '16 hours') >= 8 then
      return true;
    end if;
    select * into v_rule from public.house_rules hr
     where hr.id = nullif(p_item ->> 'rule_id', '')::uuid and hr.household_id = p_household
       and hr.deleted_at is null and hr.kind in ('rule', 'slip');
    insert into public.slips (id, household_id, child_id, rule_id, label, emoji, fix, level, happened_at, via, client_op_id)
    values (coalesce(v_id, gen_random_uuid()), p_household, v_child, v_rule.id,
            left(coalesce(v_rule.title, nullif(btrim(p_item ->> 'label'), ''), 'A slip'), 80),
            coalesce(v_rule.emoji, nullif(p_item ->> 'emoji', '')),
            left(coalesce(case when v_rule.kind = 'slip' then nullif(btrim(v_rule.detail), '') end,
                          case when v_rule.id is null then nullif(btrim(p_item ->> 'fix'), '') end,
                          'Talk it over with a grown-up.'), 120),
            least(3, greatest(1, coalesce(v_rule.level, case when v_rule.kind = 'rule' then 2 end,
                                          case when (p_item ->> 'level') ~ '^[123]$' then (p_item ->> 'level')::int end, 1))),
            greatest(v_at, now() - interval '12 hours'), 'wall', nullif(p_item ->> 'op_id', ''))
    on conflict do nothing;
    return true;
  end if;
  return false;
end $function$;
revoke all on function public.slip_apply(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.slip_apply(uuid, jsonb) to service_role;

-- ── 9. The walls carry both lists (full bodies, as they run) ─────────────────────────────
-- kiosk_broadcast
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
             'chore_completions','lists','recipes','photos','slips','bin_items','consequences','day_grades') then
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

-- kiosk_snapshot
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
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', ph.id, 'caption', ph.caption, 'taken_at', ph.taken_at, 'width', ph.width, 'height', ph.height, 'show_on_wall', ph.show_on_wall, 'favorite', ph.favorite, 'created_at', ph.created_at, 'updated_at', ph.updated_at, 'deleted_at', ph.deleted_at) order by coalesce(ph.taken_at, ph.created_at) desc) from public.photos ph where ph.household_id = p_household and ((p_since is null and ph.deleted_at is null) or (p_since is not null and ph.updated_at > p_since))), '[]'::jsonb),
    'groundings', coalesce((select jsonb_agg(to_jsonb(g)) from public.groundings g join public.children c on c.id = g.child_id where c.household_id = p_household and ((p_since is null and g.deleted_at is null and g.status = 'active') or (p_since is not null and g.updated_at > p_since))), '[]'::jsonb),
    'corners', coalesce((select jsonb_agg(to_jsonb(co)) from public.corners co join public.children c on c.id = co.child_id where c.household_id = p_household and ((p_since is null and co.deleted_at is null and co.status = 'active' and (co.started_at + make_interval(mins => co.duration_minutes)) > now()) or (p_since is not null and co.updated_at > p_since))), '[]'::jsonb),
    'slips', coalesce((select jsonb_agg(to_jsonb(sl) - 'note' - 'logged_by' - 'client_op_id' - 'household_id' order by sl.happened_at desc) from public.slips sl where sl.household_id = p_household and sl.deleted_at is null and sl.happened_at > now() - interval '15 days'), '[]'::jsonb),
    'bin_items', coalesce((select jsonb_agg(to_jsonb(bi) - 'created_by' - 'household_id' order by bi.started_at) from public.bin_items bi where bi.household_id = p_household and bi.deleted_at is null and (bi.returned_at is null or bi.returned_at > now() - interval '2 days')), '[]'::jsonb),
    'consequences', coalesce((select jsonb_agg(to_jsonb(cq) - 'household_id' order by cq.created_at) from public.consequences cq where cq.household_id = p_household and cq.created_at > now() - interval '3 days'), '[]'::jsonb),
    'day_grades', coalesce((select jsonb_agg(to_jsonb(dg) - 'household_id' - 'created_at' order by dg.day) from public.day_grades dg where dg.household_id = p_household and dg.day > current_date - 15), '[]'::jsonb),
    'completions', coalesce((
      select jsonb_agg(jsonb_build_object('child_id', rl.child_id, 'ref', coalesce(rl.step_id, rl.chore_id), 'kind', case when rl.step_id is not null then 'step' else 'chore' end, 'at', rl.created_at))
      from public.reward_log rl join public.children c on c.id = rl.child_id
      where c.household_id = p_household and rl.deleted_at is null and rl.reason in ('step','chore')
        and coalesce(rl.step_id, rl.chore_id) is not null and rl.created_at >= (now() - interval '2 days')
    ), '[]'::jsonb),
    -- A grown-up's routine check-offs: the complete last two days, every time (no delta), so a
    -- wall can tell "never done" from "un-marked on the phone".
    'person_completions', coalesce((
      select jsonb_agg(jsonb_build_object('person_id', pc.person_id, 'step_id', pc.step_id, 'at', pc.created_at) order by pc.created_at)
      from public.person_completions pc
      where pc.household_id = p_household and pc.step_id is not null and pc.created_at >= (now() - interval '2 days')
    ), '[]'::jsonb),
    'deletions', case when p_since is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('entity', d.entity, 'entity_id', d.entity_id)) from public.kiosk_deletions d where d.household_id = p_household and d.deleted_at > p_since), '[]'::jsonb) end,
    'server_time', now()
  );
$function$;

-- The walls hear about both.
create or replace trigger kiosk_broadcast_t after insert or update or delete on public.consequences
  for each row execute function public.kiosk_broadcast();
create or replace trigger kiosk_broadcast_t after insert or update or delete on public.day_grades
  for each row execute function public.kiosk_broadcast();
