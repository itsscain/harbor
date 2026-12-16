import { NextResponse } from "next/server";
import { checkCoach } from "@/lib/ai/slips";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// The AI helper's self-test. It runs the coach's own request (lib/ai/slips.ts) with the key this
// server holds, on a made-up note about nobody, and says what the API answered at each step. It
// is behind the same bearer as the pulse, so it's run from the database (pg_net + the Vault
// secret) and nobody ever has to paste a key into a chat or a form to find out why it fails:
//
//   select net.http_post(url := 'https://<site>/api/cron/ai-check',
//     headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret
//       from vault.decrypted_secrets where name = 'harbor_pulse_secret')),
//     body := '{}'::jsonb, timeout_milliseconds := 58000);
//   select status_code, content from net._http_response order by id desc limit 1;
//
// The answer never holds the key: only its length and whether it looks like one.

function authorized(req: Request): boolean {
  const secret = process.env.PULSE_SECRET || process.env.CRON_SECRET;
  if (!secret) return true; // local dev
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  // (?deep=1 also runs the longer "two weeks" ask.)
  const result = await checkCoach(process.env.ANTHROPIC_API_KEY ?? "", new URL(req.url).searchParams.get("deep") === "1");
  return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
