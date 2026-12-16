-- 0104 — Notifications that put themselves away.
--
-- A notification can say what it's ABOUT (`ref`, e.g. "request:<id>"). When that thing is
-- handled, by anyone and from anywhere (a phone, the wall's PIN pad, a job), what was said about
-- it is marked read for every grown-up of the family, so the bell counts what still needs
-- someone, not what a spouse already answered.
--
-- And once a day's worth of time has passed twice over, the kinds that are only news (the
-- morning summary, an event reminder, a lesson done, a new rank) stop counting as unread.
-- Anything that asks for a grown-up stays until it's handled or opened.

alter table public.notifications add column if not exists ref text;
create index if not exists notifications_ref_idx on public.notifications (household_id, ref) where ref is not null;

-- A kid's ask, a "stuck on a step", a "finished every routine": answered → put away.
create or replace function public.requests_resolve_notifications()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.status is distinct from old.status and new.status <> 'pending' then
    update public.notifications
    set status = 'read'
    where household_id = new.household_id and ref = 'request:' || new.id::text and status = 'unread';
  end if;
  return null;
end $$;

drop trigger if exists requests_resolve_notifications_t on public.requests;
create trigger requests_resolve_notifications_t
after update of status on public.requests
for each row execute function public.requests_resolve_notifications();

-- Old news stops counting (run by the pulse, hourly). Returns how many were put away.
create or replace function public.notifications_age_out()
returns integer
language sql
security definer
set search_path to ''
as $$
  with done as (
    update public.notifications
    set status = 'read'
    where status = 'unread'
      and created_at < now() - interval '48 hours'
      and category in ('events', 'briefing', 'digest', 'learning', 'moments', 'routines', 'messages')
    returning 1
  )
  select count(*)::integer from done
$$;
revoke all on function public.notifications_age_out() from public, anon, authenticated;
grant execute on function public.notifications_age_out() to service_role;
revoke all on function public.requests_resolve_notifications() from public, anon, authenticated;
