import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications/dispatch";
import { spanWords, untilWords } from "@/lib/kiosk/grounding";

export const dynamic = "force-dynamic";

// Stars for time off a grounding (0098). A paired wall proves itself with its device secret and
// asks for ONE trade for one kid. The database decides everything — whether the family switched
// this on, the price, the kid's balance, the half-the-grounding limit — and does the stars and
// the new end time together (kiosk_ground_time_off). Then the grown-ups' phones are told what
// was traded, unless a grown-up just typed the PIN for it at the wall.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Trade = {
  ok: boolean;
  reason?: string;
  need?: number;
  again?: boolean;
  took_min?: number;
  cost?: number;
  ends_at?: string | null;
  ended?: boolean;
  earned_back_min?: number;
  points?: number;
  name?: string;
  tz?: string;
  household?: string;
};

export async function POST(req: Request) {
  let body: { secret?: unknown; childId?: unknown; opId?: unknown; approved?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  }
  const secret = typeof body.secret === "string" && UUID.test(body.secret) ? body.secret : null;
  const childId = typeof body.childId === "string" && UUID.test(body.childId) ? body.childId : null;
  const opId = typeof body.opId === "string" && UUID.test(body.opId) ? body.opId : null;
  if (!secret) return NextResponse.json({ ok: false, reason: "unauthorized" }, { status: 401 });
  if (!childId || !opId) return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ ok: false, reason: "unconfigured" }, { status: 503 });
  }
  const { data, error } = await admin.rpc("kiosk_ground_time_off", { p_secret: secret, p_child: childId, p_op: `timeoff:${opId}` });
  if (error) {
    const unauthorized = /unauthorized_device/.test(error.message);
    return NextResponse.json({ ok: false, reason: unauthorized ? "unauthorized" : "failed" }, { status: unauthorized ? 401 : 500 });
  }
  const t = (data ?? { ok: false }) as Trade;
  if (!t.ok) return NextResponse.json({ ok: false, reason: t.reason ?? "failed", need: t.need ?? 0 }, { headers: { "cache-control": "no-store" } });

  // Tell the grown-ups (a trade a grown-up just OK'd with the PIN needs no telling).
  if (t.household && t.took_min && !t.again && body.approved !== true) {
    const until = t.ends_at && !t.ended ? untilWords(Date.parse(t.ends_at), Date.now(), t.tz ?? "America/New_York") : null;
    await notify({
      householdId: t.household,
      category: "moments",
      childId,
      title: `${t.name ?? "Your kid"} took ${spanWords(t.took_min)} off their grounding`,
      body: `Traded ${t.cost} ${t.cost === 1 ? "star" : "stars"}. ${until ? `Grounded until ${until} now.` : "That was the last of it: the grounding is over."}`,
      route: `/app/children/${childId}`,
    });
  }
  return NextResponse.json(
    { ok: true, tookMin: t.took_min ?? 0, endsAt: t.ends_at ?? null, ended: t.ended === true, earnedBackMin: t.earned_back_min ?? null, points: t.points ?? 0 },
    { headers: { "cache-control": "no-store" } },
  );
}
