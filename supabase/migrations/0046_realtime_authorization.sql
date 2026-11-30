-- Restored from the live migration history (20260627191145) — it was applied but never
-- committed.
-- Real-Time §4.2/§10 — authorize RECEIPT of the household nudge topics. realtime.messages
-- has RLS on with no policy → everything was denied (the wall never got nudged). Allow
-- anon (the device-secret wall) + authenticated (parents) to RECEIVE broadcast on the
-- per-household topics. Safe: these messages are data-free "something changed" pings; the
-- topic is the household UUID (unguessable) and all real data is pulled over the existing
-- RLS/device-secret path. We do NOT grant write here — sends come from SECURITY DEFINER
-- triggers (kiosk_broadcast), so clients can never forge a nudge.
drop policy if exists kiosk_receive_household_nudges on realtime.messages;
create policy kiosk_receive_household_nudges
  on realtime.messages
  for select
  to anon, authenticated
  using (realtime.topic() like 'hh:%' and extension = 'broadcast');
