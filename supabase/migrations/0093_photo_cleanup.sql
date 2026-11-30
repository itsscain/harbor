-- Harbor 3 · P5 — removed photos really go. A photo removed on a phone keeps its files for 30 days
-- (Undo, and a safety net), then its files and its row are deleted for good. Files that never got
-- a photo row (an upload that stopped halfway, or a family that was deleted) go after a day.
-- Storage files can only be deleted through the Storage API (storage.protect_objects_delete), so
-- the database FINDS the work (photo_purge_candidates) and FINISHES it (photo_purge_finish); the
-- server's pulse job (lib/photos/purge.ts) deletes the files in between. A file any live photo
-- still points at is never a candidate. Service role only.

create index if not exists photos_removed_idx on public.photos (deleted_at) where deleted_at is not null;
create index if not exists photos_path_display_idx on public.photos (path_display);
create index if not exists photos_path_thumb_idx on public.photos (path_thumb);

create or replace function public.photo_purge_candidates(p_limit integer default 200)
returns table (name text, photo_id uuid, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  (
    select o.name, ph.id, 'removed'::text
      from public.photos ph
      join storage.objects o
        on o.bucket_id = 'family-photos' and o.name in (ph.path_display, ph.path_thumb)
     where ph.deleted_at < now() - interval '30 days'
       and not exists (select 1 from public.photos l where l.deleted_at is null and l.path_display = o.name)
       and not exists (select 1 from public.photos l where l.deleted_at is null and l.path_thumb = o.name)
     order by ph.deleted_at
     limit greatest(coalesce(p_limit, 200), 0)
  )
  union all
  (
    select o.name, null::uuid, 'orphan'::text
      from storage.objects o
     where o.bucket_id = 'family-photos'
       and o.created_at < now() - interval '1 day'
       and not exists (select 1 from public.photos l where l.path_display = o.name)
       and not exists (select 1 from public.photos l where l.path_thumb = o.name)
     order by o.created_at
     limit greatest(coalesce(p_limit, 200), 0)
  );
$$;

create or replace function public.photo_purge_finish(p_limit integer default 500)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  -- These left every wall 30+ days ago (deleted_at), so no wall needs a nudge.
  perform set_config('harbor.mute_broadcast', 'on', true);
  delete from public.photos ph
   where ph.id in (
     select p2.id
       from public.photos p2
      where p2.deleted_at < now() - interval '30 days'
        and not exists (
          select 1 from storage.objects o
           where o.bucket_id = 'family-photos' and o.name in (p2.path_display, p2.path_thumb)
        )
      limit greatest(coalesce(p_limit, 500), 0)
   );
  get diagnostics n = row_count;
  return n;
end
$$;

revoke all on function public.photo_purge_candidates(integer) from public, anon, authenticated;
revoke all on function public.photo_purge_finish(integer) from public, anon, authenticated;
grant execute on function public.photo_purge_candidates(integer) to service_role;
grant execute on function public.photo_purge_finish(integer) to service_role;
