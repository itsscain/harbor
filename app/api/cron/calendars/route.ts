import { NextResponse } from "next/server";
import { syncDueSources } from "@/lib/calendar/sources";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Harbor 3 · P2b — refreshes subscribed calendars (iCloud, Outlook, school/team feeds). Called every
// 15 minutes by Supabase pg_cron (0086) with the same Vault-held bearer as the pulse. Each feed is
// fetched conditionally, so an unchanged calendar costs one tiny request and no wall refresh.

function authorized(req: Request): boolean {
  const secret = process.env.PULSE_SECRET || process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production"; // local dev only
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function run(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const r = await syncDueSources(45_000);
    return NextResponse.json({ ok: true, ...r });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = run;
export const GET = run;
