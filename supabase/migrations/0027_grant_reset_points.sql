-- Restored from the live migration history (20260623004714) — it was applied but never
-- committed. The kiosk runs as the anon role; grant execute like the other kiosk RPCs
-- (rpc_kiosk_pair/pull/push). Device-secret validation inside is the authz.
grant execute on function public.rpc_kiosk_reset_points(uuid) to anon, authenticated;
