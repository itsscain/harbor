import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications/dispatch";
import { claimOnce } from "@/lib/notifications/cron";
import { firstName } from "@/lib/members";
import { dayKeyInTz, tzFromSettings, wallTimeToUtcMs } from "@/lib/tz";
import { goodDayMinute, readSlipSettings } from "@/lib/slips";
import { STEP_NAME, ageOn, issuedWords, readPlan, rungAt, type Consequence } from "@/lib/discipline";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Fired by a DB trigger (slips_notify → net.http_post, 0100) when something happens to a slip
// AT A WALL: a kid says one is made right ("fixed"), or a grown-up logged one behind the PIN
// ("logged"). A slip logged on a phone is told by the action itself (it knows who logged it).
// Bearer matches the pulse (Vault → PULSE_SECRET).
//
// "Made right" goes to the grown-ups as good news, and as a nudge: the fix is the moment for a
// kind word. Told once per slip; a wall that was offline and sends it hours late says nothing.

function authorized(req: Request): boolean {
  const secret = process.env.PULSE_SECRET || process.env.CRON_SECRET;
  if (!secret) return true; // local dev
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });

  let slipId = "";
  let event = "";
  try {
    const j = (await req.json()) as { slip_id?: string; event?: string };
    slipId = String(j?.slip_id ?? "");
    event = String(j?.event ?? "");
  } catch {
    /* no body */
  }
  if (!slipId || (event !== "fixed" && event !== "logged")) return Response.json({ ok: false, error: "bad request" }, { status: 400 });

  const admin = createAdminClient();
  const { data: s } = await admin.from("slips").select("id, household_id, child_id, label, fix, happened_at, fixed_at, fixed_by, via, deleted_at").eq("id", slipId).maybeSingle();
  if (!s || s.deleted_at) return Response.json({ ok: true, skipped: "not found" });
  const { data: kid } = await admin.from("children").select("name, birthday, settings").eq("id", s.child_id).maybeSingle();
  const name = firstName(kid?.name ?? "Your kid");
  const route = `/app/children/${s.child_id}?tab=slips`;

  if (event === "fixed") {
    if (!s.fixed_at || s.fixed_by !== "kid") return Response.json({ ok: true, skipped: "not fixed by the kid" });
    if (Date.now() - Date.parse(s.fixed_at) > 30 * 60_000) return Response.json({ ok: true, skipped: "stale" });
    if (!(await claimOnce(admin, s.household_id, "slip_fixed", s.id, "once"))) return Response.json({ ok: true, skipped: "told already" });
    await notify({
      householdId: s.household_id,
      category: "slips",
      childId: s.child_id,
      title: `${name} made it right`,
      body: `${s.label}. A good moment for a kind word. If it isn't done, send it back as "not yet".`,
      route,
    });
    return Response.json({ ok: true, notified: true });
  }

  // Logged at the wall by a grown-up.
  if (s.via !== "wall") return Response.json({ ok: true, skipped: "logged on a phone" });
  if (Date.now() - Date.parse(s.happened_at) > 30 * 60_000) return Response.json({ ok: true, skipped: "stale" });
  if (!(await claimOnce(admin, s.household_id, "slip_logged", s.id, "once"))) return Response.json({ ok: true, skipped: "told already" });
  const { data: hh } = await admin.from("households").select("settings").eq("id", s.household_id).maybeSingle();
  const tz = tzFromSettings((hh?.settings ?? null) as Record<string, unknown> | null);
  const dayStart = new Date(wallTimeToUtcMs(`${dayKeyInTz(Date.now(), tz)}T00:00`, tz)).toISOString();
  const { count } = await admin.from("slips").select("id", { count: "exact", head: true }).eq("child_id", s.child_id).is("deleted_at", null).gte("happened_at", dayStart);
  const n = count ?? 1;
  // What the family's plan set off (the database did it as the slip went in), and the step it
  // names for this many in a day when the family decides each time.
  const plan = readPlan(hh?.settings);
  let more = "";
  if (plan.on) {
    const { data: cons } = await admin.from("consequences").select("id, child_id, slip_id, kind, stars, back, label, ref_id, rung, day, created_at, undone_at").eq("slip_id", s.id);
    const issued = issuedWords((cons ?? []) as Consequence[]);
    if (issued) more = ` ${issued}`;
    if (plan.ladder === "ask") {
      const rung = rungAt(plan, n, { age: ageOn(kid?.birthday, Date.now()), hasThings: readSlipSettings(kid?.settings).things.length > 0, checkAt: goodDayMinute(kid?.settings) });
      if (rung) more += ` Your plan's next step is ${STEP_NAME[rung.step].toLowerCase()}: open ${name}'s slips to give it.`;
    }
  }
  await notify({
    householdId: s.household_id,
    category: "slips",
    childId: s.child_id,
    title: `A slip for ${name}: ${s.label}`,
    body: `Logged at the wall. ${n === 1 ? "The first today" : `${n} today`}.${more}`,
    route,
  });
  return Response.json({ ok: true, notified: true });
}

export const GET = handle;
export const POST = handle;
