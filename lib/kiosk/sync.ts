import { createClient } from "@/lib/supabase/client";
import { normalizePairingCode } from "@/lib/pairing-format";
import { tzFromSettings, dayKeyInTz } from "@/lib/tz";
import type { Json } from "@/lib/database.types";
import type { LearnSnapshot } from "@/lib/learn/progress";
import type { KioskSnapshot, KioskState, Mutation } from "./types";
import { withStamp, withoutStamp } from "./personDay";
import type { Slip } from "@/lib/slips";

type Identified = { id: string; deleted_at?: string | null };

function mergeById<T extends Identified>(existing: T[], incoming: T[]): T[] {
  const base = Array.isArray(existing) ? existing : [];
  const inc = Array.isArray(incoming) ? incoming : [];
  const map = new Map(base.map((x) => [x.id, x]));
  for (const row of inc) {
    if (!row || !row.id) continue;
    if (row.deleted_at) map.delete(row.id);
    else map.set(row.id, row);
  }
  return Array.from(map.values());
}

/** The server's slips, plus what this wall did that hasn't landed yet: a slip a kid marked made
 *  right stays marked, and one a grown-up just logged here stays on the list. Pure; exported
 *  for tests. */
export function withUnsentSlips(server: Slip[], local: Slip[], outbox: Mutation[]): Slip[] {
  const fixes = new Map<string, string>();
  const adds = new Set<string>();
  for (const m of outbox) {
    if (m.kind === "slip_fix") fixes.set(m.id, m.created_at);
    else if (m.kind === "slip_add") adds.add(m.id);
  }
  if (!fixes.size && !adds.size) return server;
  const have = new Set(server.map((s) => s.id));
  const out = server.map((s) => (fixes.has(s.id) && !s.fixed_at ? { ...s, fixed_at: fixes.get(s.id)!, fixed_by: "kid" } : s));
  for (const s of local) if (adds.has(s.id) && !have.has(s.id)) out.push(fixes.has(s.id) && !s.fixed_at ? { ...s, fixed_at: fixes.get(s.id)!, fixed_by: "kid" } : s);
  return out;
}

/** Chore marks from the last 10 days only (the week chart + Today need no more). */
function recentMarks<T extends { day: string }>(marks: T[], serverTime: string | undefined): T[] {
  const ref = serverTime ? Date.parse(serverTime) : Date.now();
  const cutoff = new Date(ref - 10 * 86_400_000).toISOString().slice(0, 10);
  return marks.filter((m) => m.day >= cutoff);
}

/** The push category a mutation travels in — the names the server lists in `accepts`. */
export function categoryOf(m: Mutation): string {
  switch (m.kind) {
    case "check_in":
      return "check_ins";
    case "completion":
      return "completions";
    case "person_completion":
      return "person_completions";
    case "med_log":
      return "med_logs";
    case "skill_progress":
      return "skill_progress";
    case "chore_done":
      return "chore_dones";
    case "chore_mark":
      return "chore_marks";
    case "redemption":
      return "redemptions";
    case "list_add":
      return "list_ops:add";
    case "list_check":
      return "list_ops:check";
    case "list_remove":
      return "list_ops:remove";
    case "list_clear":
      return "list_ops:clear";
    case "request":
      return "requests";
    case "slip_fix":
      return "slip_ops:fix";
    case "slip_add":
      return "slip_ops:add";
  }
}

/** The id the server reports a failed item by (null for items that carry none). */
function opIdOf(m: Mutation): string | null {
  if ("op_id" in m && m.op_id) return m.op_id;
  if (m.kind === "list_add") return m.client_id;
  if (m.kind === "list_check" || m.kind === "list_remove") return m.id;
  if (m.kind === "list_clear") return m.list_id;
  return null;
}

const MAX_PUSH_TRIES = 6;

/** What stays queued after a push. A server that names what it `accepts` (0082+) clears only
 *  those categories and keeps anything that `failed` there for a retry; after a few tries an
 *  item moves to the dead letters instead of blocking — or vanishing. A legacy reply (no
 *  `accepts`) took everything, as before. Pure; exported for tests. */
export function settleOutbox(
  state: Pick<KioskState, "outbox" | "pushTries" | "deadLetter">,
  reply: unknown,
): Pick<KioskState, "outbox" | "pushTries" | "deadLetter"> {
  const r = (reply ?? null) as { accepts?: unknown; failed?: unknown } | null;
  if (!r || !Array.isArray(r.accepts)) return { outbox: [], pushTries: {}, deadLetter: state.deadLetter };
  const accepts = new Set(r.accepts.map(String));
  const failed = new Set(Array.isArray(r.failed) ? r.failed.map(String) : []);
  const tries = { ...(state.pushTries ?? {}) };
  const keep: Mutation[] = [];
  const dead: Mutation[] = [];
  for (const m of state.outbox) {
    const id = opIdOf(m);
    const landed = accepts.has(categoryOf(m)) && !(id && failed.has(id));
    const key = id ?? `${categoryOf(m)}:${m.created_at}`;
    if (landed) {
      delete tries[key];
      continue;
    }
    const n = (tries[key] ?? 0) + 1;
    if (n >= MAX_PUSH_TRIES) {
      dead.push(m);
      delete tries[key];
    } else {
      tries[key] = n;
      keep.push(m);
    }
  }
  return { outbox: keep, pushTries: tries, deadLetter: [...(state.deadLetter ?? []), ...dead].slice(-50) };
}

function buildPayload(outbox: Mutation[]): Json {
  const check_ins: Json[] = [];
  const completions: Json[] = [];
  const chore_dones: Json[] = [];
  const chore_marks: Json[] = [];
  const person_completions: Json[] = [];
  const med_logs: Json[] = [];
  const skill_progress: Json[] = [];
  const redemptions: Json[] = [];
  const list_ops: Json[] = [];
  const requests: Json[] = [];
  const slip_ops: Json[] = [];
  for (const m of outbox) {
    if (m.kind === "check_in")
      check_ins.push({ child_id: m.child_id, feeling: m.feeling, note: m.note, created_at: m.created_at });
    else if (m.kind === "completion")
      completions.push({
        op_id: m.op_id,
        child_id: m.child_id,
        step_id: m.step_id,
        points: m.points,
        created_at: m.created_at,
      });
    else if (m.kind === "person_completion")
      person_completions.push({
        op_id: m.op_id,
        person_id: m.person_id,
        step_id: m.step_id,
        created_at: m.created_at,
      });
    else if (m.kind === "med_log")
      med_logs.push({
        op_id: m.op_id,
        child_id: m.child_id,
        medication_id: m.medication_id,
        dose_date: m.dose_date,
        dose_time: m.dose_time,
        confirmed_by: m.confirmed_by,
        created_at: m.created_at,
      });
    else if (m.kind === "skill_progress")
      skill_progress.push({
        child_id: m.child_id,
        step_id: m.step_id,
        streak: m.streak,
        level_earned: m.level_earned,
        last_date: m.last_date,
      });
    else if (m.kind === "chore_done")
      chore_dones.push({
        op_id: m.op_id,
        child_id: m.child_id,
        chore_id: m.chore_id,
        points: m.points,
        created_at: m.created_at,
      });
    else if (m.kind === "chore_mark")
      chore_marks.push({
        op_id: m.op_id,
        member_id: m.member_id,
        chore_id: m.chore_id,
        day: m.day,
        created_at: m.created_at,
      });
    else if (m.kind === "redemption")
      redemptions.push({
        op_id: m.op_id,
        child_id: m.child_id,
        points: m.points,
        reason: m.reason,
        label: m.label ?? null,
        store_item_id: m.store_item_id ?? null,
        created_at: m.created_at,
      });
    else if (m.kind === "list_add")
      list_ops.push({
        op: "add",
        client_id: m.client_id,
        name: m.name,
        category: m.category,
        list_kind: m.list_kind,
        list_id: m.list_id ?? null,
        added_by_label: m.added_by_label,
        created_at: m.created_at,
      });
    else if (m.kind === "list_check")
      list_ops.push({ op: "check", id: m.id, checked: m.checked, created_at: m.created_at });
    else if (m.kind === "list_remove") list_ops.push({ op: "remove", id: m.id, created_at: m.created_at });
    else if (m.kind === "list_clear") list_ops.push({ op: "clear", list_id: m.list_id, created_at: m.created_at });
    else if (m.kind === "request")
      requests.push({
        op_id: m.op_id,
        child_id: m.child_id,
        kind: m.request_kind,
        amount: m.amount,
        body: m.body,
        created_at: m.created_at,
      });
    else if (m.kind === "slip_fix") slip_ops.push({ op: "fix", op_id: m.op_id, id: m.id, created_at: m.created_at });
    else if (m.kind === "slip_add")
      slip_ops.push({ op: "add", op_id: m.op_id, id: m.id, child_id: m.child_id, rule_id: m.rule_id, label: m.label, emoji: m.emoji, fix: m.fix, ...(m.level ? { level: m.level } : {}), created_at: m.created_at });
  }
  return { check_ins, completions, chore_dones, chore_marks, person_completions, med_logs, skill_progress, redemptions, list_ops, requests, slip_ops };
}

export function applyPull(state: KioskState, snap: KioskSnapshot, replace = false): KioskState {
  if (!snap || typeof snap !== "object") return state;
  // Delta pulls MERGE (additive + tombstones). A full refresh (replace=true, from
  // a since=null pull that returns the complete set) REPLACES server-authored
  // arrays so anything no longer on the server — e.g. a stale cached message — is
  // pruned locally. Kiosk-authored data (progress, outbox, points) is untouched.
  const pull = <T extends Identified>(existing: T[], incoming: T[] | undefined): T[] =>
    replace ? (Array.isArray(incoming) ? incoming : []) : mergeById(existing ?? [], incoming ?? []);
  const next: KioskState = {
    ...state,
    snapshot: {
      ...state.snapshot,
      household: snap.household ?? state.snapshot.household,
      children: pull(state.snapshot.children, snap.children),
      people: pull(state.snapshot.people ?? [], snap.people),
      routines: pull(state.snapshot.routines, snap.routines),
      steps: pull(state.snapshot.steps, snap.steps),
      schedule_templates: pull(state.snapshot.schedule_templates ?? [], snap.schedule_templates),
      routine_child_overrides: pull(state.snapshot.routine_child_overrides ?? [], snap.routine_child_overrides),
      chores: pull(state.snapshot.chores ?? [], snap.chores),
      chore_completions: recentMarks(pull(state.snapshot.chore_completions ?? [], snap.chore_completions), snap.server_time),
      medications: pull(state.snapshot.medications ?? [], snap.medications),
      medication_logs: pull(state.snapshot.medication_logs ?? [], snap.medication_logs),
      skill_progress: pull(state.snapshot.skill_progress ?? [], snap.skill_progress),
      calm_tools: pull(state.snapshot.calm_tools, snap.calm_tools),
      house_rules: pull(state.snapshot.house_rules ?? [], snap.house_rules),
      events: pull(state.snapshot.events ?? [], snap.events),
      // Always the complete (small) list — replace, never merge.
      calendar_sources: Array.isArray(snap.calendar_sources) ? snap.calendar_sources : (state.snapshot.calendar_sources ?? []),
      store_items: pull(state.snapshot.store_items ?? [], snap.store_items),
      lists: pull(state.snapshot.lists ?? [], snap.lists),
      list_items: pull(state.snapshot.list_items ?? [], snap.list_items),
      wall_messages: pull(state.snapshot.wall_messages ?? [], snap.wall_messages),
      wall_commands: pull(state.snapshot.wall_commands ?? [], snap.wall_commands),
      requests: pull(state.snapshot.requests ?? [], snap.requests),
      reminders: pull(state.snapshot.reminders ?? [], snap.reminders),
      meals: pull(state.snapshot.meals ?? [], snap.meals),
      recipes: pull(state.snapshot.recipes ?? [], snap.recipes),
      photos: pull(state.snapshot.photos ?? [], snap.photos),
      groundings: pull(state.snapshot.groundings ?? [], snap.groundings),
      corners: pull(state.snapshot.corners ?? [], snap.corners),
      // Always the complete recent lists (0100): what the server has, plus what this wall did
      // and hasn't sent yet. A server that doesn't send them yet leaves ours alone.
      slips: Array.isArray(snap.slips) ? withUnsentSlips(snap.slips, state.snapshot.slips ?? [], state.outbox) : (state.snapshot.slips ?? []),
      bin_items: Array.isArray(snap.bin_items) ? snap.bin_items : (state.snapshot.bin_items ?? []),
      consequences: Array.isArray(snap.consequences) ? snap.consequences : (state.snapshot.consequences ?? []),
      day_grades: Array.isArray(snap.day_grades) ? snap.day_grades : (state.snapshot.day_grades ?? []),
      day_colors: Array.isArray(snap.day_colors) ? snap.day_colors : (state.snapshot.day_colors ?? []),
      server_time: snap.server_time,
    },
    lastSync: snap.server_time,
    // Re-anchor trusted time (§1.2): the server time is fresh + clears any clock-
    // suspect flag; record the wall clock + trusted day for the offset + freeze.
    trustedAt: Date.now(),
    // (The FAMILY's day, as everywhere else — it used to be the tablet's own time zone, so a
    // wall set to another zone could freeze on the wrong day while its clock looked wrong.)
    lastTrustedDay: snap.server_time
      ? dayKeyInTz(Date.parse(snap.server_time), tzFromSettings(((snap.household ?? state.snapshot.household)?.settings ?? null) as Record<string, unknown> | null))
      : state.lastTrustedDay,
    lastSeenWall: Date.now(),
    clockSuspect: false,
  };
  // Apply hard-deletion tombstones: drop the child + everything tied to it locally.
  const childDeletions = new Set(
    (snap.deletions ?? []).filter((d) => d.entity === "child").map((d) => d.entity_id),
  );
  if (childDeletions.size) {
    const s = next.snapshot;
    const goneRoutineIds = new Set(
      s.routines.filter((r) => r.child_id != null && childDeletions.has(r.child_id)).map((r) => r.id),
    );
    s.children = s.children.filter((c) => !childDeletions.has(c.id));
    s.routines = s.routines.filter((r) => r.child_id == null || !childDeletions.has(r.child_id));
    s.steps = s.steps.filter((st) => !goneRoutineIds.has(st.routine_id));
    // A gone kid's own chores go; shared ones just lose them (the server's copy follows).
    s.chores = (s.chores ?? [])
      .map((x) => (x.assignee_ids?.some((id) => childDeletions.has(id)) ? { ...x, assignee_ids: x.assignee_ids.filter((id) => !childDeletions.has(id)) } : x))
      .filter((x) => !(x.child_id && childDeletions.has(x.child_id) && !(x.assignee_ids ?? []).length));
    s.chore_completions = (s.chore_completions ?? []).filter((m) => !childDeletions.has(m.member_id));
    // Shared routines survive a child deletion (child_id == null above) — but their
    // per-child overrides for the gone child don't.
    s.routine_child_overrides = (s.routine_child_overrides ?? []).filter(
      (x) => !childDeletions.has(x.child_id),
    );
    s.store_items = (s.store_items ?? []).filter((x) => !x.child_id || !childDeletions.has(x.child_id));
    s.events = (s.events ?? []).filter((x) => !x.child_id || !childDeletions.has(x.child_id));
    s.wall_messages = (s.wall_messages ?? []).filter((x) => !x.child_id || !childDeletions.has(x.child_id));
    s.calm_tools = s.calm_tools.filter((x) => !x.child_id || !childDeletions.has(x.child_id));
  }

  // Adopt server points (we only get here after a clean push, so no local loss).
  const points = { ...next.points };
  for (const rw of snap.rewards ?? []) points[rw.child_id] = rw.points_total;
  for (const id of childDeletions) delete points[id];
  next.points = points;
  // Their sea miles and usual day come with the same rows (a server from before 0103 sends
  // neither, and what the wall already knew stays).
  const miles = { ...(next.miles ?? {}) };
  const pace = { ...(next.pace ?? {}) };
  for (const rw of snap.rewards ?? []) {
    if (typeof rw.miles === "number") miles[rw.child_id] = rw.miles;
    if (typeof rw.per_day === "number") pace[rw.child_id] = rw.per_day;
  }
  for (const id of childDeletions) {
    delete miles[id];
    delete pace[id];
  }
  next.miles = miles;
  next.pace = pace;

  // Cross-device done-state (Lantern ↔ wall realtime): union today's step/chore completions
  // from ANY device into local progress, bucketed by the FAMILY-tz service day. Additive only
  // (local unpushed completions are never dropped); points still come from `rewards` above, so
  // this only mirrors the CHECKMARK — never a double-award. Idempotent across repeated pulls.
  if (Array.isArray(snap.completions) && snap.completions.length) {
    const tz = tzFromSettings(next.snapshot.household.settings as Record<string, unknown> | null);
    const today = snap.server_time ? dayKeyInTz(new Date(snap.server_time), tz) : null;
    if (today) {
      const progress = { ...next.progress };
      const resetAt = next.resetAt ?? {};
      for (const comp of snap.completions) {
        if (!comp?.child_id || !comp?.ref) continue;
        if (childDeletions.has(comp.child_id)) continue;
        if (dayKeyInTz(new Date(comp.at), tz) !== today) continue; // only today's checkmarks
        // Don't resurrect checkmarks a local "reset today" just cleared (§ reset-day).
        const ra = resetAt[comp.child_id];
        if (ra && new Date(comp.at).getTime() <= ra) continue;
        const cur = progress[comp.child_id]?.date === today ? progress[comp.child_id] : { date: today, completed: [] };
        if (!cur.completed.includes(comp.ref)) {
          progress[comp.child_id] = { date: today, completed: [...cur.completed, comp.ref] };
        } else if (progress[comp.child_id] !== cur) {
          progress[comp.child_id] = cur;
        }
      }
      next.progress = progress;
    }
  }

  if (Array.isArray(snap.chore_completions) && snap.chore_completions.length) {
    const tz = tzFromSettings(next.snapshot.household.settings as Record<string, unknown> | null);
    const today = snap.server_time ? dayKeyInTz(new Date(snap.server_time), tz) : null;
    if (today) {
      const kids = new Set(next.snapshot.children.map((c) => c.id));
      const pending = new Set(
        next.outbox.filter((m) => m.kind === "chore_mark" && m.day === today).map((m) => (m.kind === "chore_mark" ? `${m.member_id}:${m.chore_id}` : "")),
      );
      const progress = { ...next.progress };
      const personProgress = { ...(next.personProgress ?? {}) };
      for (const mark of snap.chore_completions) {
        if (!mark?.member_id || !mark?.chore_id || mark.day !== today) continue;
        const grownUp = !kids.has(mark.member_id);
        const book = grownUp ? personProgress : progress;
        const cur = book[mark.member_id]?.date === today ? book[mark.member_id] : { date: today, completed: [] as string[] };
        const has = cur.completed.includes(mark.chore_id);
        if (mark.deleted_at) {
          if (has && !pending.has(`${mark.member_id}:${mark.chore_id}`)) {
            book[mark.member_id] = { date: today, completed: cur.completed.filter((id) => id !== mark.chore_id) };
            next.doneAt = withoutStamp(next.doneAt, mark.member_id, mark.chore_id);
          }
        } else {
          if (!has) book[mark.member_id] = { date: today, completed: [...cur.completed, mark.chore_id] };
          // (When a grown-up did it — they get the record, kids get the stars.)
          if (grownUp) next.doneAt = withStamp(next.doneAt, today, mark.member_id, mark.chore_id, mark.created_at, true);
        }
      }
      next.progress = progress;
      next.personProgress = personProgress;
    }
  }

  // A grown-up's routine check-offs from every device (0096). The server sends the complete
  // recent list, so today's are exactly: what the server has + what this wall hasn't sent yet.
  // One un-marked on a phone comes off here too, and every device shows the same times.
  if (Array.isArray(snap.person_completions)) {
    const tz = tzFromSettings(next.snapshot.household.settings as Record<string, unknown> | null);
    const today = snap.server_time ? dayKeyInTz(new Date(snap.server_time), tz) : null;
    if (today) {
      const stepIds = new Set(next.snapshot.steps.map((x) => x.id));
      const unsent = new Set(next.outbox.flatMap((m) => (m.kind === "person_completion" && m.op_id.endsWith(`:${today}`) ? [`${m.person_id}:${m.step_id}`] : [])));
      const server = new Map<string, Map<string, string>>();
      for (const pc of snap.person_completions) {
        if (!pc?.person_id || !pc?.step_id || !pc.at || dayKeyInTz(new Date(pc.at), tz) !== today) continue;
        if (!server.has(pc.person_id)) server.set(pc.person_id, new Map());
        server.get(pc.person_id)!.set(pc.step_id, pc.at);
      }
      const personProgress = { ...(next.personProgress ?? {}) };
      for (const pid of new Set([...server.keys(), ...Object.keys(personProgress)])) {
        const cur = personProgress[pid]?.date === today ? personProgress[pid] : { date: today, completed: [] as string[] };
        const have = server.get(pid) ?? new Map<string, string>();
        const kept = cur.completed.filter((id) => !stepIds.has(id) || have.has(id) || unsent.has(`${pid}:${id}`));
        for (const id of cur.completed) if (!kept.includes(id)) next.doneAt = withoutStamp(next.doneAt, pid, id);
        const added = [...have.keys()].filter((id) => !kept.includes(id));
        if (kept.length !== cur.completed.length || added.length) personProgress[pid] = { date: today, completed: [...kept, ...added] };
        for (const [id, at] of have) next.doneAt = withStamp(next.doneAt, today, pid, id, at, true);
      }
      next.personProgress = personProgress;
    }
  }

  // Adopt an account-level PIN set remotely; keep the local PIN if none.
  if (snap.household?.parent_pin_hash) next.pinHash = snap.household.parent_pin_hash;
  return next;
}

/**
 * Pair a device with a household using a one-time code. Network is required for
 * this single step; everything afterward works offline.
 */
export async function pairDevice(code: string): Promise<{
  device_secret: string;
  household_id: string;
  kind?: string;
  child_id?: string | null;
  snapshot: KioskSnapshot;
}> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("rpc_kiosk_pair", {
    p_code: normalizePairingCode(code),
  });
  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("invalid_or_used_code")) {
      throw new Error("That code wasn't found. Double-check the setup email and try again.");
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      throw new Error("No internet yet. Connect this tablet to Wi-Fi, then try again.");
    }
    throw new Error("Couldn't reach Harbor just now. Check the connection and retry.");
  }
  return data as { device_secret: string; household_id: string; kind?: string; child_id?: string | null; snapshot: KioskSnapshot };
}

/**
 * Push pending mutations and pull remote edits whenever the device is online — free for
 * every paired family (phone → wall editing is core, not a Plus perk). Daily kiosk use never
 * depends on it: offline, the wall keeps running from IndexedDB.
 * Returns the (possibly updated) state; on failure returns the input unchanged.
 */
export async function syncNow(state: KioskState, opts?: { full?: boolean; learn?: boolean }): Promise<KioskState> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return state;

  const supabase = createClient();
  let next = state;

  if (next.outbox.length > 0) {
    const { data: pushed, error } = await supabase.rpc("rpc_kiosk_push", {
      p_secret: next.deviceSecret,
      p_payload: buildPayload(next.outbox),
    });
    if (error) return next; // keep the outbox; we'll retry on the next tick
    // Clear only what the server took (the accepts/failed handshake) — never drop a change
    // it didn't understand.
    next = { ...next, ...settleOutbox(next, pushed) };
  }

  // Harbor Learn rides its own RPC (the core push/pull stay untouched). It runs BEFORE the pull
  // so the stars a finished lesson earns arrive in this same sync. Only when there's something
  // to send, a Learn change was nudged, on a full refresh, or every couple of minutes.
  const learnDue =
    (next.learnOutbox?.length ?? 0) > 0 ||
    (next.learnEvents?.length ?? 0) > 0 ||
    opts?.learn ||
    opts?.full ||
    !next.learnSyncedAt ||
    Date.now() - next.learnSyncedAt > LEARN_REFRESH_MS;
  if (learnDue) next = await syncLearn(supabase, next);

  // full=true → pull the complete set (since=null) and REPLACE local arrays,
  // self-healing any stale/orphaned cached rows. Otherwise a cheap delta pull.
  const { data, error } = await supabase.rpc("rpc_kiosk_pull", {
    p_secret: next.deviceSecret,
    p_since: opts?.full ? undefined : (next.lastSync ?? undefined),
  });
  if (!error && data) next = applyPull(next, data as KioskSnapshot, opts?.full ?? false);
  return next;
}

const LEARN_REFRESH_MS = 2 * 60_000;

/** Send finished lessons and shell events (shop, chests, boat looks), get the latest Learn state
 *  back. A failure keeps both outboxes and never blocks the rest of the sync — the wall's lessons
 *  keep working offline either way. */
async function syncLearn(supabase: ReturnType<typeof createClient>, state: KioskState): Promise<KioskState> {
  const pending = state.learnOutbox ?? [];
  const events = state.learnEvents ?? [];
  const batch = pending.slice(0, 150); // the RPC takes up to 200 per call; the rest go next time
  const evBatch = events.slice(0, 150);
  try {
    const { data, error } = await supabase.rpc("rpc_learn_sync", {
      p_secret: state.deviceSecret,
      p_results: batch as unknown as Json,
      p_events: evBatch as unknown as Json,
    });
    if (error || !data || typeof data !== "object") return state;
    return { ...state, learn: data as unknown as LearnSnapshot, learnOutbox: pending.slice(batch.length), learnEvents: events.slice(evBatch.length), learnSyncedAt: Date.now() };
  } catch {
    return state;
  }
}
