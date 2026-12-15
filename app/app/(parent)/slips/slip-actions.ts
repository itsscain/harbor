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
  SLIP_FIX_DEFAULT,
  SLIP_GOAL_MOST,
  SLIP_HARD_DAY,
  SLIP_OPEN_DAYS,
  SLIP_STARTERS,
  SLIP_YOUNGEST,
  THINGS_MOST,
  binSuggest,
  readSlipSettings,
  slipsAllowed,
  whenWords,
  type Thing,
} from "@/lib/slips";

// Slips, and the bin: what a grown-up does from the phone. Every action RETURNS an honest
// result; removing is soft, so the toast can offer Undo. The rules themselves (a good day, what
// is still to make right, when a thing is back) live in lib/slips.ts; the database holds the
// same lines (0100: 8 a day, the bin's clock, "back sooner when it's all made right").

export type SlipResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };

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
  if (input.ruleId) {
    const { data: rule } = await supabase.from("house_rules").select("id, kind, title, detail, emoji").eq("id", input.ruleId).eq("household_id", household.id).is("deleted_at", null).maybeSingle();
    if (!rule || rule.kind === "consequence") return { ok: false, error: "That isn't on your list anymore." };
    ruleId = rule.id;
    label = clip(rule.title, 80);
    emoji = rule.emoji;
    fix = rule.kind === "slip" ? clip(rule.detail, 120) : clip(input.fix, 120);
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
  const goal = readSlipSettings(kid.settings).goal;
  // The other grown-ups hear about it (whoever logged it already knows).
  await notify({
    householdId: household.id,
    category: "slips",
    childId: kid.id,
    exceptParentIds: [profile.id],
    title: `A slip for ${firstName(kid.name)}: ${label}`,
    body: `${n === 1 ? "The first today" : `${n} today`}${n > goal ? `, past the good-day line of ${goal}` : ""}. It's on their screen with what makes it right.`,
    route: route(kid.id),
  });
  return { ok: true, id: data.id, message: `Slip logged for ${firstName(kid.name)}${n >= SLIP_HARD_DAY ? ` · ${n} today` : ""}` };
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
  return { ok: true, message: "Slip is back" };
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
export async function nameSlip(input: { title: string; fix: string; emoji?: string | null }): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const title = clip(input.title, 80);
  if (!title) return { ok: false, error: "Name it first." };
  const { data: have } = await supabase.from("house_rules").select("id, title, sort_order").eq("household_id", household.id).eq("kind", "slip").is("deleted_at", null).order("sort_order", { ascending: false });
  const same = (have ?? []).find((r) => r.title.trim().toLowerCase() === title.toLowerCase());
  if (same) return { ok: true, id: same.id, message: "It's already on your list" };
  const { data, error } = await supabase
    .from("house_rules")
    .insert({ household_id: household.id, kind: "slip", title, detail: clip(input.fix, 120), emoji: clip(input.emoji, 16), sort_order: ((have?.[0]?.sort_order as number) ?? -1) + 1 })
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

/** A good day is this many slips or fewer · stars for a good day (0 = none). */
export async function saveSlipSettings(childId: string, patch: { goal?: number; stars?: number }): Promise<SlipResult> {
  return patchSettings(await ctx(), childId, (s) => {
    if (patch.goal !== undefined) s.slipGoal = clampInt(patch.goal, 0, SLIP_GOAL_MOST);
    if (patch.stars !== undefined) s.slipStars = clampInt(patch.stars, 0, 10);
    return s;
  });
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

/** Harbor's starter slips, for a family with none yet. */
export async function addStarterSlips(): Promise<SlipResult> {
  const { household, supabase } = await ctx();
  const { count } = await supabase.from("house_rules").select("id", { count: "exact", head: true }).eq("household_id", household.id).eq("kind", "slip").is("deleted_at", null);
  if ((count ?? 0) > 0) return { ok: true, message: "You already have slips on your list" };
  const { error } = await supabase.from("house_rules").insert(SLIP_STARTERS.map((s, i) => ({ household_id: household.id, kind: "slip", title: s.title, detail: s.fix, emoji: s.emoji, sort_order: i })));
  if (error) return { ok: false, error: "Couldn't add those. Try again." };
  revalidatePath("/app/rules");
  revalidatePath("/app");
  return { ok: true, message: "Added: change anything you like" };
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
