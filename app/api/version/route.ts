import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Which build is live. An always-on wall asks this now and then: its page never reloads by
// itself, so this is how it learns there is a newer release to load (lib/kiosk/autoUpdate.ts).
// Never cached (the wall's service worker leaves /api alone too).
export function GET() {
  return NextResponse.json({ build: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev" }, { headers: { "cache-control": "no-store" } });
}
