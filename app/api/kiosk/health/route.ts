import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// A screen says how its own voice has been doing since it loaded (lib/kiosk/voice.ts →
// voiceHealthNote): how many lines played, from where, how many saved clips were unreadable and
// replaced, how many couldn't sound. It's kept as that screen's status note
// (device_pairings.status_note), so a problem nobody can hear from here can still be SEEN.
// The screen proves itself with its device secret; nothing about the family is in the note.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  let body: { secret?: unknown; note?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const secret = typeof body.secret === "string" && UUID.test(body.secret) ? body.secret : null;
  if (!secret) return NextResponse.json({ ok: false }, { status: 401 });
  const note =
    typeof body.note === "string"
      ? body.note
          .replace(/[^\x20-\x7E·]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 400)
      : "";
  if (!note) return NextResponse.json({ ok: false }, { status: 400 });

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  const { data, error } = await admin.from("device_pairings").update({ status_note: note }).eq("device_secret", secret).eq("status", "paired").select("id");
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  if (!data || data.length === 0) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
