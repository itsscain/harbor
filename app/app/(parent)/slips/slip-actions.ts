"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getMyHousehold } from "@/lib/household";
import { tzFromSettings, dayKeyInTz, wallTimeToUtcMs } from "@/lib/tz";
import type { Json } from "@/lib/database.types";
import { notify } from "@/lib/notifications/dispatch";
import { firstName } from "@/lib/members";
import { guessStepIcon } from "@/lib/step-icon";
import {
  BIN_LONGEST_MS,
  BIN_MOST,
  FOCUS_MOST,
  SLIP_DAY_MOST,
  SLIP_FIRST,
  SLIP_FIX_DEFAULT,
  SLIP_HARD_DAY,
  SLIP_OPEN_DAYS,
  SLIP_STARTERS,
  SLIP_YOUNGEST,
  THINGS_MOST,
  binSuggest,
  goodDayMinute,
  readSlipSettings,
  slipsAllowed,
  whenWords,
  type Thing,
} from "@/lib/slips";
import { STEPS, STEP_NAME, ageOn, issuedWords, planJson, presetPlan, readPlan, rungAt, typicalStep, type Consequence, type Plan, type PresetKey, type Step } from "@/lib/discipline";
import { LINE_MAX, LINE_MIN, SCORE_STARS_MOST, readScore } from "@/lib/grade";
import { chartJson, colorLabel, colorName, colorStars, readChart } from "@/lib/color-chart";
import { addDays } from "@/lib/slips";

// Slips, and the bin: what a grown-up does from the phone. Every action RETURNS an honest
// result; removing is soft, so the toast can offer Undo. The rules themselves (a good day, what
// is still to make right, when a thing is back) live in lib/slips.ts; the database holds the
// same lines (0100: 8 a day, the bin's clock, "back sooner when it's all made right"). What a
// slip SETS OFF is the family's plan (lib/discipline.ts): the database issues it (0101), and
// these actions only read back what it did, so the toast can say it.

/** The plan names a step for this slip and the family decides each time: the sheet asks. */
export type SlipAsk = { slipId: string; step: Step; at: number };
export type SlipResult = { ok: true; message?: string; id?: string; ask?: SlipAsk | null } | { ok: false; error: string };

const CONSEQUENCE_COLS = "id, child_id, slip_id, kind, stars, back, label, ref_id, rung, day, created_at, undone_at";

const clip = (v: unknown, max: number): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};
const clampInt = (v: unknown, lo: number, hi: number, fb = lo): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
};

async function ctx() {
  const profile = await requireUser();
  const household = await getMyHousehold();
  if (!household) throw new Error("No household found.");
  const supabase = await createClient();
  const tz = tzFromSettings((household.settings ?? {}) as Record<string, unknown>);
  return { profile, household, supabase, tz };
}
type Ctx = Awaited<ReturnType<typeof ctx>>;

async function kidOf({ supabase, household }: Ctx, childId: string) {
  const { data } = await supabase.from("children").select("id, name, birthday, settings").eq("id", childId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
  return data;
}

function touch(childId?: string) {
  revalidatePath("/app");
  if (childId) revalidatePath(`/app/children/${childId}`);
}

const route = (childId: string) => `/app/children/${childId}?tab=slips`;

// ── Slips ────────────────────────────────────────────────────────────────────────────────────

/** Log a slip. A rule of the family's (a named slip, or a house rule) gives its own words;
 *  otherwise the words typed. It lands on the kid's own screen with what makes it right. */
export async function logSlip(input: {
  childId: string;
  ruleId?: string | null;
  label?: string | null;
  emoji?: string | null;
  fix?: string | null;
  /** 1 small · 2 a rule · 3 serious (a named slip or a house rule brings its own). */
  level?: number | null;
  note?: string | null;
  minutesAgo?: number | null;
}): Promise<SlipResult> {
  const c = await ctx();
  const { profile, household, supabase, tz } = c;
  const kid = await kidOf(c, input.childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  if (!slipsAllowed(kid.birthday, Date.now())) return { ok: false, error: `Slips aren't for kids under ${SLIP_YOUNGEST}. A reminder in the moment does more at that age.` };

  let label: string | null;
  let emoji: string | null;
  let fix: string | null;
  let ruleId: string | null = null;
  let level = clampInt(input.level, 1, 3, 1);
  if (input.ruleId) {
    const { data: rule } = await supabase.from("house_rules").select("id, kind, title, detail, emoji, level").eq("id", input.ruleId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
    if (!rule || rule.kind === "consequence") return { ok: false, error: "That isn't on your list anymore." };
    ruleId = rule.id;
    label = clip(rule.title, 80);
    emoji = rule.emoji;
    fix = rule.kind === "slip" ? clip(rule.detail, 120) : clip(input.fix, 120);
    level = rule.kind === "slip" ? clampInt(rule.level, 1, 3, 1) : 2;
  } else {
    label = clip(input.label, 80);
    emoji = clip(input.emoji, 16);
    fix = clip(input.fix, 120);
  }
  if (!label) return { ok: false, error: "Say what happened first." };

  const now = Date.now();
  const todayKey = dayKeyInTz(now, tz);
  const dayStart = wallTimeToUtcMs(`${todayKey}T00:00`, tz);
  // A slip belongs to today: "earlier" never reaches back into yesterday.
  const at = Math.max(dayStart + 60_000, now - clampInt(input.minutesAgo, 0, 12 * 60) * 60_000);

  const { count } = await supabase.from("slips").select("id", { count: "exact", head: true }).eq("child_id", kid.id).is("deleted_at", null).gte("happened_at", new Date(dayStart).toISOString());
  const before = count ?? 0;
  if (before >= SLIP_DAY_MOST) return { ok: false, error: `That's ${SLIP_DAY_MOST} today, the most Harbor counts in a day. Tomorrow starts fresh.` };

  const { data, error } = await supabase
    .from("slips")
    .insert({
      household_id: household.id,
      child_id: kid.id,
      rule_id: ruleId,
      label,
      emoji,
      fix: fix ?? SLIP_FIX_DEFAULT,
      level,
      note: clip(input.note, 300),
      happened_at: new Date(Math.min(at, now)).toISOString(),
      logged_by: profile.id,
      via: "phone",
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't log that. Try again." };
  touch(kid.id);

  const n = before + 1;
  // What the family's plan set off (the database did it as the slip went in), and the step it
  // names for this many in a day when the family decides each time.
  const plan = readPlan(household.settings);
  let issued: string | null = null;
  let ask: SlipAsk | null = null;
  if (plan.on) {
    const { data: cons } = await supabase.from("consequences").select(CONSEQUENCE_COLS).eq("slip_id", data.id);
    issued = issuedWords((cons ?? []) as Consequence[]);
    if (plan.ladder === "ask") {
      const rung = rungAt(plan, n, { age: ageOn(kid.birthday, now), hasThings: readSlipSettings(kid.settings).things.length > 0, checkAt: goodDayMinute(kid.settings) });
      if (rung) ask = { slipId: data.id, step: rung.step, at: rung.at };
    }
  }
  // The other grown-ups hear about it (whoever logged it already knows).
  await notify({
    householdId: household.id,
    category: "slips",
    childId: kid.id,
    exceptParentIds: [profile.id],
    title: `A slip for ${firstName(kid.name)}: ${label}`,
    body: `${n === 1 ? "The first today" : `${n} today`}. ${issued ?? "It's on their screen with what makes it right."}`,
    route: route(kid.id),
  });
  return { ok: true, id: data.id, ask, message: `Slip logged for ${firstName(kid.name)}${n >= SLIP_HARD_DAY ? ` · ${n} today` : ""}${issued ? `. ${issued}` : ""}` };
}

/** Take a slip off the record (logged by mistake). Soft, so it can come back. */
export async function removeSlip(id: string): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const { data, error } = await supabase.from("slips").update({ deleted_at: new Date().toISOString() }).eq("id", id).eq("household_id", household.id).select("child_id").maybeSingle();
  if (error || !data) return { ok: false, error: "Couldn't remove that." };
  touch(data.child_id);
  return { ok: true, message: "Slip removed" };
}

export async function restoreSlip(id: string): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const { data, error } = await supabase.from("slips").update({ deleted_at: null }).eq("id", id).eq("household_id", household.id).select("child_id").maybeSingle();
  if (error || !data) return { ok: false, error: "Couldn't bring it back." };
  touch(data.child_id);
  // (Removing a slip took back everything it set off. Bringing the slip back brings back the
  // record only: nothing is charged or given a second time.)
  const { count } = await supabase.from("consequences").select("id", { count: "exact", head: true }).eq("slip_id", id).not("undone_at", "is", null);
  return { ok: true, message: (count ?? 0) > 0 ? "Slip is back. What it set off stays taken back." : "Slip is back" };
}

/** A grown-up says it's made right, or looks at a kid's fix and says "not yet" (it goes back on
 *  their screen, saying a grown-up looked). */
export async function setSlipFixed(id: string, fixed: boolean): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("slips")
    .update(fixed ? { fixed_at: now, fixed_by: "grownup", sent_back_at: null } : { fixed_at: null, fixed_by: null, sent_back_at: now })
    .eq("id", id)
    .eq("household_id", household.id)
    .is("deleted_at", null)
    .select("child_id")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "Couldn't change that. Try again." };
  touch(data.child_id);
  return { ok: true, message: fixed ? "Marked made right" : "Sent back: not yet" };
}

// ── What a slip sets off ─────────────────────────────────────────────────────────────────────

const NOTHING: Record<Step, string> = {
  calm: "A calm-down is already running.",
  job: "Nothing given: one make-up job a day, and none under the plan's age.",
  bin: "Nothing given: something is already in the bin. One clock at a time.",
  ground: "Nothing given: they're already grounded, or under the plan's age.",
};

/** Give one short step for a slip, by hand (the plan asks first, or a grown-up just decides). */
export async function giveStep(slipId: string, step: Step): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  if (!STEPS.includes(step)) return { ok: false, error: "That isn't a step Harbor gives." };
  const { data: slip } = await supabase.from("slips").select("id, child_id").eq("id", slipId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
  if (!slip) return { ok: false, error: "That slip isn't there anymore." };
  const { data, error } = await supabase.rpc("rpc_issue_consequence", { p_slip: slip.id, p_do: step });
  if (error) return { ok: false, error: "Couldn't do that. Try again." };
  if (!data) return { ok: false, error: NOTHING[step] };
  const { data: row } = await supabase.from("consequences").select("label").eq("id", data).maybeSingle();
  touch(slip.child_id);
  revalidatePath("/app/behavior");
  return { ok: true, id: data, message: row?.label ?? STEP_NAME[step] };
}

/** Take one consequence back: the stars return, the job goes, the thing comes out, the
 *  grounding ends. */
export async function takeBack(id: string): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const { data: row } = await supabase.from("consequences").select("id, child_id").eq("id", id).eq("household_id", household.id).maybeSingle();
  if (!row) return { ok: false, error: "That isn't there anymore." };
  const { data, error } = await supabase.rpc("rpc_undo_consequence", { p_id: row.id });
  if (error) return { ok: false, error: "Couldn't take that back. Try again." };
  touch(row.child_id);
  revalidatePath("/app/behavior");
  return { ok: true, message: data ? "Taken back" : "It was already taken back" };
}

/** What one finished step usually earns in this family (two weeks of their own stars). */
async function familyStep({ supabase, household }: Ctx): Promise<number> {
  const { data: kids } = await supabase.from("children").select("id").eq("household_id", household.id).is("deleted_at", null);
  const ids = (kids ?? []).map((k) => k.id);
  if (!ids.length) return 1;
  const { data } = await supabase.from("reward_log").select("delta, reason").in("child_id", ids).in("reason", ["step", "chore"]).gt("delta", 0).is("deleted_at", null).gte("created_at", new Date(Date.now() - 14 * 86_400_000).toISOString()).limit(3000);
  return typicalStep(data ?? []);
}

async function saveHouseholdSetting(c: Ctx, key: string, value: unknown): Promise<boolean> {
  const settings = { ...((c.household.settings ?? {}) as Record<string, unknown>), [key]: value };
  const { error } = await c.supabase.from("households").update({ settings: settings as Json }).eq("id", c.household.id);
  revalidatePath("/app/behavior");
  revalidatePath("/app");
  return !error;
}

/** The family's plan: one of Harbor's three, sized to what a step earns in this house, or the
 *  family's own (made safe before it's stored). */
export async function savePlan(input: { preset: PresetKey } | { plan: unknown }): Promise<SlipResult> {
  const c = await ctx();
  const now = readPlan(c.household.settings);
  const next: Plan = "preset" in input ? presetPlan(input.preset, await familyStep(c), now.jobs.length ? now : undefined) : readPlan({ discipline: input.plan });
  if (!(await saveHouseholdSetting(c, "discipline", planJson(next)))) return { ok: false, error: "Couldn't save that. Try again." };
  return { ok: true, message: next.on ? "Plan saved. It's on each kid's own screen." : "Notes only: nothing happens by itself" };
}

/** The day's score: on or off, the stars for a good and a great day, and whether kids see the
 *  number. Switched on for the first time, the stars are sized to what a step earns here. */
export async function saveScore(patch: { on?: boolean; good?: number; great?: number; number?: boolean }): Promise<SlipResult> {
  const c = await ctx();
  const raw = (((c.household.settings ?? {}) as Record<string, unknown>).score ?? {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...raw };
  if (patch.on !== undefined) next.on = patch.on === true;
  if (patch.number !== undefined) next.number = patch.number !== false;
  if (patch.on === true && raw.good == null) {
    const step = await familyStep(c);
    next.good = Math.min(SCORE_STARS_MOST, 2 * step);
    next.great = Math.min(SCORE_STARS_MOST, 3 * step);
  }
  if (patch.good !== undefined) next.good = clampInt(patch.good, 0, SCORE_STARS_MOST);
  if (patch.great !== undefined) next.great = clampInt(patch.great, 0, SCORE_STARS_MOST);
  const safe = readScore({ score: next });
  if (!(await saveHouseholdSetting(c, "score", { on: safe.on ?? false, good: safe.good, great: safe.great, number: safe.number }))) return { ok: false, error: "Couldn't save that. Try again." };
  return { ok: true, message: patch.on === true ? "Every kid's day is scored" : patch.on === false ? "The day's score is off" : "Saved" };
}

/** A private note on a slip (never shown on a wall). */
export async function saveSlipNote(id: string, formData: FormData): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const { data, error } = await supabase.from("slips").update({ note: clip(formData.get("note"), 300) }).eq("id", id).eq("household_id", household.id).select("child_id").maybeSingle();
  if (error || !data) return { ok: false, error: "Couldn't save that note." };
  touch(data.child_id);
  return { ok: true, message: "Note saved" };
}

/** The other half, as easy as a slip: you caught them doing it right. One star, said on their wall. */
export async function caughtRight(input: { childId: string; what: string; emoji?: string | null }): Promise<SlipResult> {
  const c = await ctx();
  const { profile, household, supabase } = c;
  const kid = await kidOf(c, input.childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const what = clip(input.what, 70) ?? "Doing it right";
  const reason = `Caught doing it right: ${what}`;
  const { error } = await supabase.rpc("rpc_parent_adjust_points", { p_child: kid.id, p_delta: 1, p_reason: `adjust:${reason}` });
  if (error) return { ok: false, error: "Couldn't give that star. Try again." };
  await supabase.from("wall_commands").insert({
    household_id: household.id,
    child_id: kid.id,
    kind: "praise",
    body: reason,
    emoji: clip(input.emoji, 16) ?? "⭐",
    payload: { stars: 1 } as never,
    created_by: profile.id,
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  });
  touch(kid.id);
  return { ok: true, message: `+1 star for ${firstName(kid.name)}: caught doing it right` };
}

// ── The bin ──────────────────────────────────────────────────────────────────────────────────

/** Put a kid's thing (up to three, as ONE decision with one clock) in the bin until an exact
 *  time: tonight, tomorrow morning, or a time picked, three days at the very most. It can come
 *  back sooner when everything is made right. While a clock is running nothing is added to it. */
export async function putInBin(childId: string, formData: FormData): Promise<SlipResult> {
  const c = await ctx();
  const { profile, household, supabase, tz } = c;
  const kid = await kidOf(c, childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const now = Date.now();
  if (!slipsAllowed(kid.birthday, now)) return { ok: false, error: `The bin isn't for kids under ${SLIP_YOUNGEST}.` };

  const mine = readSlipSettings(kid.settings).things;
  let picked: unknown = [];
  try {
    picked = JSON.parse(String(formData.get("things") ?? "[]"));
  } catch {
    picked = [];
  }
  const ids = Array.isArray(picked) ? picked.filter((x): x is string => typeof x === "string") : [];
  const things: { name: string; emoji: string | null }[] = mine.filter((t) => ids.includes(t.id)).map((t) => ({ name: t.name, emoji: t.pic }));
  const other = clip(formData.get("other"), 40);
  if (other && !things.some((t) => t.name.toLowerCase() === other.toLowerCase())) things.push({ name: other, emoji: clip(formData.get("otherPic"), 16) });
  if (things.length === 0) return { ok: false, error: "Pick what goes in the bin." };
  if (things.length > BIN_MOST) return { ok: false, error: `${BIN_MOST} things at the most. Short and clear works as well as more.` };

  // When it comes back: always an exact time.
  const mode = String(formData.get("when") ?? "");
  const suggest = binSuggest(now, tz);
  let naive: string | null = null;
  if (mode === "tonight") naive = suggest.tonight;
  else if (mode === "morning") naive = suggest.morning;
  else {
    const date = String(formData.get("date") ?? "");
    const time = String(formData.get("time") ?? "").slice(0, 5);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time)) naive = `${date}T${time}`;
  }
  if (!naive) return { ok: false, error: "Pick when it comes back." };
  const endsAt = wallTimeToUtcMs(naive, tz);
  if (!Number.isFinite(endsAt) || endsAt < now + 10 * 60_000) return { ok: false, error: "Pick a time that's still ahead." };
  if (endsAt > now + BIN_LONGEST_MS) return { ok: false, error: "Three days is the longest. Short works as well as long, and a kid can see the end of it." };

  // One clock at a time: tidy rows whose time has come, then look for one still running.
  const nowIso = new Date(now).toISOString();
  await supabase.from("bin_items").update({ returned_at: nowIso, returned_how: "time" }).eq("child_id", kid.id).is("returned_at", null).is("deleted_at", null).lte("ends_at", nowIso);
  const { data: held } = await supabase.from("bin_items").select("name, ends_at").eq("child_id", kid.id).is("returned_at", null).is("deleted_at", null).limit(1);
  if (held?.length) {
    return { ok: false, error: `${held[0].name} is already in the bin, back ${whenWords(Date.parse(held[0].ends_at), now, tz)}. One clock at a time: give it back first if you want to start over.` };
  }

  // "Sooner when it's all made right" only means something when there is something to make right.
  const { count: open } = await supabase
    .from("slips")
    .select("id", { count: "exact", head: true })
    .eq("child_id", kid.id)
    .is("deleted_at", null)
    .is("fixed_at", null)
    .not("fix", "is", null)
    .gte("happened_at", new Date(now - SLIP_OPEN_DAYS * 86_400_000).toISOString());
  const early = formData.get("early") === "on" && (open ?? 0) > 0;
  const reason = clip(formData.get("reason"), 120);

  const { error } = await supabase.from("bin_items").insert(
    things.map((t) => ({
      household_id: household.id,
      child_id: kid.id,
      name: t.name,
      emoji: t.emoji,
      reason,
      started_at: nowIso,
      ends_at: new Date(endsAt).toISOString(),
      early_on_fix: early,
      created_by: profile.id,
    })),
  );
  if (error) return { ok: false, error: error.code === "23505" ? "That's already in the bin." : "Couldn't do that. Try again." };
  touch(kid.id);
  const names = things.map((t) => t.name).join(" and ");
  const back = whenWords(endsAt, now, tz);
  await notify({
    householdId: household.id,
    category: "slips",
    childId: kid.id,
    exceptParentIds: [profile.id],
    title: `${names} ${things.length === 1 ? "is" : "are"} in the bin for ${firstName(kid.name)}`,
    body: `Back ${back}${early ? ", or sooner once everything is made right" : ""}.`,
    route: route(kid.id),
  });
  return { ok: true, message: `${names}: in the bin, back ${back}` };
}

/** Give a thing back now (or everything, with no id). */
export async function giveBack(childId: string, id?: string | null): Promise<SlipResult> {
  const c = await ctx();
  const { supabase } = c;
  const kid = await kidOf(c, childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  let q = supabase.from("bin_items").update({ returned_at: new Date().toISOString(), returned_how: "grownup" }).eq("child_id", kid.id).is("returned_at", null).is("deleted_at", null);
  if (id) q = q.eq("id", id);
  const { data, error } = await q.select("id, name");
  if (error) return { ok: false, error: "Couldn't do that. Try again." };
  if (!data?.length) return { ok: true, message: "It was already back" };
  touch(kid.id);
  return { ok: true, id: data.map((d) => d.id).join(","), message: `${data.map((d) => d.name).join(" and ")}: given back` };
}

/** Undo for "give back": the thing goes back in until its time (if that hasn't passed). */
export async function undoGiveBack(childId: string, ids: string): Promise<SlipResult> {
  const c = await ctx();
  const { supabase } = c;
  const kid = await kidOf(c, childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const list = ids.split(",").filter(Boolean);
  if (!list.length) return { ok: true };
  const { error } = await supabase.from("bin_items").update({ returned_at: null, returned_how: null }).eq("child_id", kid.id).in("id", list).gt("ends_at", new Date().toISOString());
  if (error) return { ok: false, error: "Couldn't undo that." };
  touch(kid.id);
  return { ok: true, message: "Back in the bin" };
}

// ── What the coach suggested, applied with one tap ───────────────────────────────────────────

export type CueInput = { kind: "new_step"; routineId: string; label: string; minutes: number } | { kind: "step_timer"; stepId: string; minutes: number };

/** A routine of this family's that this kid follows (their own, or a shared one they're on). */
async function routineFor(c: Ctx, childId: string, routineId: string) {
  const { data } = await c.supabase.from("routines").select("id, name, child_id, scope, assigned_child_ids").eq("id", routineId).eq("household_id", c.household.id).is("deleted_at", null).maybeSingle();
  if (!data) return null;
  return data.child_id === childId || (data.scope === "shared" && (data.assigned_child_ids ?? []).includes(childId)) ? data : null;
}

/** Turn a slip into something that prevents it: a step on a routine (with a timer the kid can
 *  see, when one is given), or a timer on a step that's already there. A cue where the thing
 *  happens does more for a kid who forgets than another slip does. */
export async function applyCue(childId: string, cue: CueInput): Promise<SlipResult & { prev?: number | null }> {
  const c = await ctx();
  const kid = await kidOf(c, childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const minutes = clampInt(cue.minutes, 0, 45);
  if (cue.kind === "new_step") {
    const routine = await routineFor(c, kid.id, cue.routineId);
    if (!routine) return { ok: false, error: "That routine isn't theirs anymore." };
    const label = clip(cue.label, 80);
    if (!label) return { ok: false, error: "Name the step first." };
    const { data: last } = await c.supabase.from("routine_steps").select("order_index").eq("routine_id", routine.id).is("deleted_at", null).order("order_index", { ascending: false }).limit(1);
    const { data, error } = await c.supabase
      .from("routine_steps")
      .insert({ routine_id: routine.id, label, icon: guessStepIcon(label), step_type: "task", kind: "standard", reward_points: 0, duration_min: minutes > 0 ? minutes : null, order_index: ((last?.[0]?.order_index as number) ?? -1) + 1 })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Couldn't add that step." };
    touch(kid.id);
    return { ok: true, id: data.id, message: `Added "${label}" to ${routine.name}${minutes > 0 ? `, with a ${minutes}-minute timer` : ""}` };
  }
  if (minutes < 1) return { ok: false, error: "Pick how many minutes." };
  const { data: step } = await c.supabase.from("routine_steps").select("id, label, duration_min, routine_id").eq("id", cue.stepId).is("deleted_at", null).maybeSingle();
  const routine = step ? await routineFor(c, kid.id, step.routine_id) : null;
  if (!step || !routine) return { ok: false, error: "That step isn't there anymore." };
  const { error } = await c.supabase.from("routine_steps").update({ duration_min: minutes }).eq("id", step.id);
  if (error) return { ok: false, error: "Couldn't set that timer." };
  touch(kid.id);
  return { ok: true, id: step.id, prev: step.duration_min, message: `"${step.label}" now has a ${minutes}-minute timer` };
}

/** Undo for applyCue: the new step goes, or the timer goes back to what it was. */
export async function undoCue(childId: string, stepId: string, was: { added: true } | { added: false; prev: number | null }): Promise<SlipResult> {
  const c = await ctx();
  const kid = await kidOf(c, childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const { data: step } = await c.supabase.from("routine_steps").select("id, routine_id").eq("id", stepId).maybeSingle();
  const routine = step ? await routineFor(c, kid.id, step.routine_id) : null;
  if (!step || !routine) return { ok: false, error: "Couldn't undo that." };
  const { error } = await c.supabase.from("routine_steps").update(was.added ? { deleted_at: new Date().toISOString() } : { duration_min: was.prev }).eq("id", step.id);
  if (error) return { ok: false, error: "Couldn't undo that." };
  touch(kid.id);
  return { ok: true, message: "Undone" };
}

/** Keep a slip the coach wrote up on the family's list, so next time it's one tap. */
export async function nameSlip(input: { title: string; fix: string; emoji?: string | null; level?: number | null }): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const title = clip(input.title, 80);
  if (!title) return { ok: false, error: "Name it first." };
  const { data: have } = await supabase.from("house_rules").select("id, title, sort_order").eq("household_id", household.id).eq("kind", "slip").is("deleted_at", null).order("sort_order", { ascending: false });
  const same = (have ?? []).find((r) => r.title.trim().toLowerCase() === title.toLowerCase());
  if (same) return { ok: true, id: same.id, message: "It's already on your list" };
  const { data, error } = await supabase
    .from("house_rules")
    .insert({ household_id: household.id, kind: "slip", title, detail: clip(input.fix, 120), emoji: clip(input.emoji, 16), level: clampInt(input.level, 1, 3, 1), sort_order: ((have?.[0]?.sort_order as number) ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't add that." };
  revalidatePath("/app/rules");
  revalidatePath("/app");
  return { ok: true, id: data.id, message: "On your list of slips" };
}

// ── A kid's settings ─────────────────────────────────────────────────────────────────────────

async function patchSettings(c: Ctx, childId: string, change: (s: Record<string, unknown>) => Record<string, unknown> | string): Promise<SlipResult> {
  const kid = await kidOf(c, childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const next = change({ ...((kid.settings ?? {}) as Record<string, unknown>) });
  if (typeof next === "string") return { ok: false, error: next };
  const { error } = await c.supabase.from("children").update({ settings: next as Json }).eq("id", kid.id);
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  touch(kid.id);
  return { ok: true, message: "Saved" };
}

/** This kid's good-day line (the day's score at or over it). null = Harbor sets it from their
 *  own last two weeks. */
export async function saveSlipSettings(childId: string, patch: { line?: number | null }): Promise<SlipResult> {
  return patchSettings(await ctx(), childId, (s) => {
    if (patch.line === null) delete s.scoreLine;
    else if (patch.line !== undefined) s.scoreLine = Math.round(clampInt(patch.line, LINE_MIN, LINE_MAX, 70) / 5) * 5;
    return s;
  });
}

// ── The school color chart ───────────────────────────────────────────────────────────────────

/** The color a kid came home from school on (lib/color-chart.ts). `color: null` clears the day.
 *  A color can give stars at home; they're settled by the difference, so changing a color never
 *  gives twice, and a hard color takes nothing that wasn't given for that same day. */
export async function setDayColor(input: { childId: string; color: string | null; day?: string | null }): Promise<SlipResult> {
  const c = await ctx();
  const { profile, household, supabase, tz } = c;
  const kid = await kidOf(c, input.childId);
  if (!kid) return { ok: false, error: "That child isn't in your family." };
  const chart = readChart(kid.settings);
  const todayKey = dayKeyInTz(Date.now(), tz);
  const day = input.day && /^\d{4}-\d{2}-\d{2}$/.test(input.day) ? input.day : todayKey;
  if (day > todayKey) return { ok: false, error: "That day hasn't happened yet." };
  if (day < addDays(todayKey, -21)) return { ok: false, error: "That's too far back to change." };
  if (input.color != null && !chart.colors.some((x) => x.key === input.color)) return { ok: false, error: "That color isn't on their chart." };

  const { data: was } = await supabase.from("day_colors").select("color, stars").eq("child_id", kid.id).eq("day", day).maybeSingle();
  const stars = input.color ? colorStars(chart, input.color) : 0;
  const delta = stars - (was?.stars ?? 0);
  if (input.color) {
    const { error } = await supabase.from("day_colors").upsert({ child_id: kid.id, day, household_id: household.id, color: input.color, stars, set_by: profile.id }, { onConflict: "child_id,day" });
    if (error) return { ok: false, error: "Couldn't save that color. Try again." };
  } else if (was) {
    const { error } = await supabase.from("day_colors").delete().eq("child_id", kid.id).eq("day", day);
    if (error) return { ok: false, error: "Couldn't clear that. Try again." };
  }
  const name = firstName(kid.name);
  if (delta !== 0) {
    await supabase.rpc("rpc_parent_adjust_points", { p_child: kid.id, p_delta: delta, p_reason: `adjust:School color: ${colorLabel(input.color ?? was?.color ?? "")}` });
    // A good color that earns stars is said on their wall, like any other praise.
    if (delta > 0 && input.color && day === todayKey) {
      await supabase.from("wall_commands").insert({
        household_id: household.id,
        child_id: kid.id,
        kind: "praise",
        body: `${colorLabel(input.color)} at school today: ${colorName(chart, input.color)}`,
        emoji: "⭐",
        payload: { stars: delta } as never,
        created_by: profile.id,
        expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      });
    }
  }
  touch(kid.id);
  if (!input.color) return { ok: true, message: was ? "Color cleared" : "Nothing to clear" };
  return { ok: true, message: `${colorLabel(input.color)} for ${name}${day === todayKey ? " today" : ""}${delta > 0 ? ` · +${delta} ${delta === 1 ? "star" : "stars"}` : ""}` };
}

/** A kid's chart: on or off, which colors their school uses, what the school calls each, the
 *  stars a color gives at home, and whether their week shows on the wall's Today. */
export async function saveColorChart(childId: string, chart: unknown): Promise<SlipResult> {
  const next = readChart({ colorChart: chart });
  if (next.on && next.colors.length < 2) return { ok: false, error: "A chart needs at least two colors." };
  const r = await patchSettings(await ctx(), childId, (s) => {
    s.colorChart = chartJson(next);
    return s;
  });
  return r.ok ? { ok: true, message: next.on ? "Chart saved" : "The color chart is off" } : r;
}

/** What this kid has that could go in the bin. Never a need. */
export async function addThing(childId: string, formData: FormData): Promise<SlipResult> {
  const name = clip(formData.get("name"), 40);
  if (!name) return { ok: false, error: "Name the thing first." };
  if (/\b(food|snack|dinner|lunch|breakfast|meal|water|bed|blanket|pillow|medicine|meds|glasses|inhaler|homework|backpack|school)\b/i.test(name)) {
    return { ok: false, error: "Not something they need: food, sleep, school things, a comfort item or medicine never go in the bin." };
  }
  const pic = clip(formData.get("pic"), 16);
  return patchSettings(await ctx(), childId, (s) => {
    const things = readSlipSettings(s).things;
    if (things.some((t) => t.name.toLowerCase() === name.toLowerCase())) return "That's already on their list.";
    if (things.length >= THINGS_MOST) return `${THINGS_MOST} things is the most.`;
    const next: Thing[] = [...things, { id: crypto.randomUUID().slice(0, 8), name, pic }];
    s.things = next;
    return s;
  });
}

export async function removeThing(childId: string, thingId: string): Promise<SlipResult> {
  return patchSettings(await ctx(), childId, (s) => {
    s.things = readSlipSettings(s).things.filter((t) => t.id !== thingId);
    return s;
  });
}

/** The few named slips this kid is working on (four at the most): they lead the list on the
 *  phone, and their "what makes it right" shows on the kid's screen as a cue. */
export async function setSlipFocus(childId: string, ruleIds: string[]): Promise<SlipResult> {
  const c = await ctx();
  const ids = [...new Set(ruleIds.filter((x) => typeof x === "string"))];
  if (ids.length > FOCUS_MOST) return { ok: false, error: `${FOCUS_MOST} at the most: a few named things work better than a long list.` };
  if (ids.length) {
    const { data } = await c.supabase.from("house_rules").select("id").eq("household_id", c.household.id).eq("kind", "slip").is("deleted_at", null).in("id", ids);
    const have = new Set((data ?? []).map((r) => r.id));
    if (ids.some((id) => !have.has(id))) return { ok: false, error: "One of those isn't on your list anymore." };
  }
  return patchSettings(c, childId, (s) => {
    s.slipFocus = ids;
    return s;
  });
}

// ── The family's named slips ─────────────────────────────────────────────────────────────────

/** Slips from Harbor's list onto the family's own: the ones picked, or the first nine. Each
 *  comes with what makes it right and its level; anything already named is left alone. */
export async function addStarterSlips(titles?: string[]): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const { data: have } = await supabase.from("house_rules").select("title, sort_order").eq("household_id", household.id).eq("kind", "slip").is("deleted_at", null);
  const mine = new Set((have ?? []).map((r) => r.title.trim().toLowerCase()));
  const want = titles?.length ? titles : SLIP_FIRST;
  const pick = SLIP_STARTERS.filter((s) => want.includes(s.title) && !mine.has(s.title.toLowerCase()));
  if (!pick.length) return { ok: true, message: "Those are already on your list" };
  const base = Math.max(-1, ...(have ?? []).map((r) => r.sort_order ?? 0)) + 1;
  const { error } = await supabase.from("house_rules").insert(pick.map((s, i) => ({ household_id: household.id, kind: "slip", title: s.title, detail: s.fix, emoji: s.emoji, level: s.level, sort_order: base + i })));
  if (error) return { ok: false, error: "Couldn't add those. Try again." };
  revalidatePath("/app/rules");
  revalidatePath("/app");
  return { ok: true, message: `Added ${pick.length}: change anything you like` };
}

/** Whether the wall's shared Today board shows how many slips a kid still has to make right.
 *  Off unless a family switches it on: slips are private to each kid's own screen. */
export async function setSlipsOnBoard(on: boolean): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const settings = { ...((household.settings ?? {}) as Record<string, unknown>), slipsOnBoard: on === true };
  const { error } = await supabase.from("households").update({ settings: settings as Json }).eq("id", household.id);
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  revalidatePath("/app/rules");
  return { ok: true, message: on ? "On the Today board" : "Only on their own screens" };
}
