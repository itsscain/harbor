-- Harbor 3 · P2b — refresh subscribed calendars every 15 minutes (offset from the pulse so they
-- don't fire together). Same pattern as 0067: the bearer is read from Vault at run time
-- (`harbor_pulse_secret`, matching Vercel's PULSE_SECRET) — never stored in this file or in
-- cron.job. Applied after the /api/cron/calendars route shipped.

do $$ begin
  perform cron.unschedule('harbor-calendars');
exception when others then null; end $$;

select cron.schedule(
  'harbor-calendars',
  '7,22,37,52 * * * *',
  $cron$
  select net.http_post(
    url := 'https://harbor-liard.vercel.app/api/cron/calendars',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'harbor_pulse_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $cron$
);
