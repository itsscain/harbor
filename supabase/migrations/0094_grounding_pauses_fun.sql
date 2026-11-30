-- Grounding pauses the fun parts of a kid's day. A step a grown-up marks "fun" (story time, free
-- time, …) is locked on the wall while that kid is grounded and doesn't count toward finishing
-- the routine, so everything else still completes. Each grounding can leave fun steps on.
-- Both tables reach the wall through to_jsonb(row) in kiosk_snapshot, so the wall sees the new
-- fields with no snapshot change; older walls simply ignore them.

alter table public.routine_steps add column if not exists is_fun boolean not null default false;
alter table public.groundings add column if not exists pause_fun boolean not null default true;
