"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  loadState,
  persistState,
  clearState,
  hashPin,
  todayKey,
} from "@/lib/kiosk/db";
import { pairDevice, syncNow } from "@/lib/kiosk/sync";
import { subscribeHousehold } from "@/lib/kiosk/realtime";
import { fetchDeviceState, nukeAndReload, wipeEverythingAndReload } from "@/lib/kiosk/deviceState";
import { captureError } from "@/lib/observability";
import { nextStreak } from "@/lib/kiosk/streak";
import { serviceDay, clockJumpedBack, trustedNow } from "@/lib/kiosk/time";
import { withStamp } from "@/lib/kiosk/personDay";
import { SKILL_THRESHOLD } from "@/lib/kiosk/skill";
import { SLIP_FIX_DEFAULT } from "@/lib/slips";
import { createClient } from "@/lib/supabase/client";
import type {
  KioskState,
  KioskSnapshot,
  KioskStep,
  KioskChore,
  KioskMedication,
  KioskStoreItem,
  KioskListItem,
} from "@/lib/kiosk/types";
import type { LearnResult } from "@/lib/learn/types";
import type { LearnEvent } from "@/lib/learn/progress";

/** The shape both pairing paths yield: the parent-initiated rpc_kiosk_pair result AND the
 *  Lantern's device-initiated claim (rpc_lantern_poll → 'claimed'). */
export type PairResult = {
  device_secret: string;
  household_id: string;
  kind?: string | null;
  child_id?: string | null;
  snapshot: KioskSnapshot;
};

export type KioskStatus = "loading" | "unpaired" | "ready" | "error";
export type SyncStatus = "idle" | "syncing" | "ok" | "error" | "offline";

export function useKiosk() {
  const [state, setState] = useState<KioskState | null>(null);
  const [status, setStatus] = useState<KioskStatus>("loading");
  const [online, setOnline] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  // Sync-health (Real-Time §8) — observable diagnostics for the Debug panel.
  const [realtimeStatus, setRealtimeStatus] = useState<string>("idle");
  const [lastNudgeAt, setLastNudgeAt] = useState<number | null>(null);
  const [lastPropagationMs, setLastPropagationMs] = useState<number | null>(null);
  // Device Management D3 — remote control surfaced from the parent's manager.
  const [identifyAt, setIdentifyAt] = useState<number | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  // Device Management D2 — this device's own settings (quiet hours, etc.), overlaid on
  // the household defaults by the shell.
  const [deviceSettings, setDeviceSettings] = useState<Record<string, unknown> | null>(null);
  const stateRef = useRef<KioskState | null>(null);
  stateRef.current = state;

  // Initial load from IndexedDB. Never leave the wall stuck on the splash:
  // a storage failure surfaces a recoverable error, and a watchdog catches hangs.
  useEffect(() => {
    let mounted = true;
    const watchdog = setTimeout(() => {
      if (mounted) setStatus((st) => (st === "loading" ? "error" : st));
    }, 8000);
    loadState()
      .then((s) => {
        if (!mounted) return;
        setState(s);
        setStatus(s ? "ready" : "unpaired");
      })
      .catch(() => {
        if (mounted) setStatus("error");
      })
      .finally(() => clearTimeout(watchdog));
    return () => {
      mounted = false;
      clearTimeout(watchdog);
    };
  }, []);

  // Persist + update helper.
  const update = useCallback(
    (mutator: (s: KioskState) => KioskState) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = mutator(prev);
        if (next !== prev) void persistState(next);
        return next;
      });
    },
    [],
  );

  // Clock-integrity watch (§1.2): track the wall clock and flag a backward jump as
  // suspect (real time never reverses — that's a kid changing the device clock to
  // re-earn). Cleared + re-anchored to server time on the next sync (applyPull).
  useEffect(() => {
    const tick = () =>
      update((s) => ({ ...s, lastSeenWall: Date.now(), clockSuspect: s.clockSuspect || clockJumpedBack(s) }));
    const id = window.setInterval(tick, 90_000);
    return () => window.clearInterval(id);
  }, [update]);

  // Background sync (free for every family; a no-op when offline). Daily use never needs it.
  // Reconciles against live state: mutations enqueued during the network await
  // are preserved (and their optimistic effects re-applied) so a tap mid-sync is
  // never lost.
  const runSync = useCallback(async (full = false, learn = false) => {
    const before = stateRef.current;
    if (!before) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("offline");
      return;
    }
    setSyncStatus("syncing");
    let synced: KioskState;
    try {
      synced = await syncNow(before, { full, learn });
    } catch (e) {
      setSyncStatus("error");
      captureError(e, { area: "sync", full });
      return;
    }
    setSyncStatus("ok");
    if (synced === before) return; // nothing changed

    setState((prev) => {
      if (!prev) return prev;
      // Entries appended after sync began (update() appends to the end).
      const newEntries = prev.outbox.slice(before.outbox.length);

      const points = { ...synced.points };
      const listItems = [...(synced.snapshot.list_items ?? [])];
      for (const m of newEntries) {
        if (m.kind === "completion" || m.kind === "chore_done")
          points[m.child_id] = (points[m.child_id] ?? 0) + m.points;
        else if (m.kind === "redemption")
          points[m.child_id] = Math.max(0, (points[m.child_id] ?? 0) - m.points);
        else if (m.kind === "list_add") {
          if (!listItems.some((li) => li.id === m.client_id)) {
            const opt = (prev.snapshot.list_items ?? []).find((li) => li.id === m.client_id);
            if (opt) listItems.push(opt);
          }
        } else if (m.kind === "list_check") {
          const idx = listItems.findIndex((li) => li.id === m.id);
          if (idx >= 0) listItems[idx] = { ...listItems[idx], checked: m.checked };
        }
      }

      // Union the pull's cross-device done-state (synced.progress, merged in applyPull) with
      // anything completed DURING the network await (prev.progress) — neither is lost. Same
      // service day → union the checkmarks; a rolled-over day → keep the local (newer) day.
      const progress: KioskState["progress"] = { ...synced.progress };
      for (const [cid, p] of Object.entries(prev.progress)) {
        const s = progress[cid];
        progress[cid] =
          s && s.date === p.date
            ? { date: p.date, completed: Array.from(new Set([...s.completed, ...p.completed])) }
            : p;
      }

      // Lessons finished (and shells spent) during the network await stay queued behind whatever
      // didn't send.
      const learnNew = (prev.learnOutbox ?? []).slice((before.learnOutbox ?? []).length);
      const eventsNew = (prev.learnEvents ?? []).slice((before.learnEvents ?? []).length);

      const merged: KioskState = {
        ...synced,
        // What the server didn't take stays queued, ahead of anything new.
        outbox: [...synced.outbox, ...newEntries],
        learnOutbox: [...(synced.learnOutbox ?? []), ...learnNew],
        learnEvents: [...(synced.learnEvents ?? []), ...eventsNew],
        progress,
        // Preserve local reset stamps (prev is authoritative — a reset may have happened
        // during the network await) so a "reset today" is never lost across a sync.
        resetAt: { ...(synced.resetAt ?? {}), ...(prev.resetAt ?? {}) },
        points,
        snapshot: { ...synced.snapshot, list_items: listItems },
      };
      void persistState(merged);
      return merged;
    });
  }, []);

  useEffect(() => {
    const setOn = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void runSync();
    };
    // Sync the moment the wall is looked at again (tab visible / window focused),
    // so a parent's edit on their phone shows up promptly instead of waiting a tick.
    const onWake = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void runSync();
    };
    setOnline(navigator.onLine);
    window.addEventListener("online", setOn);
    window.addEventListener("offline", setOn);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    void runSync(true); // boot: full reconcile so stale/orphaned cached rows self-heal
    const id = window.setInterval(runSync, 30_000);
    // Periodic full reconcile (cheap-enough, every ~13 min) so a long-running wall
    // prunes any stale cached rows without needing a reload.
    const fullId = window.setInterval(() => runSync(true), 13 * 60_000);
    return () => {
      window.removeEventListener("online", setOn);
      window.removeEventListener("offline", setOn);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.clearInterval(id);
      window.clearInterval(fullId);
    };
  }, [runSync]);

  // Realtime nudge (Real-Time §4) — a parent's change reaches the wall in < 1s instead
  // of waiting for the 30s poll. Subscribe to the household's public, data-free topic;
  // on a nudge, debounce + delta-pull (the same authoritative path as the poll, so the
  // two can never diverge). The 30s poll + reconcile-on-wake remain the backstop.
  const householdId = state?.snapshot.household.id;
  useEffect(() => {
    if (!householdId) return;
    let t: number | undefined;
    let learnNudged = false;
    const nudge = (payload?: { at?: number; tbl?: string }) => {
      const now = Date.now();
      setLastNudgeAt(now);
      // Edit→wall propagation (§8 freshness SLO). payload.at is server epoch seconds;
      // guard against device-clock skew so a bad clock can't show nonsense.
      if (payload?.at) {
        const ms = now - payload.at * 1000;
        if (ms >= 0 && ms < 60_000) setLastPropagationMs(ms);
      }
      // A Learn change (grade, assignment) rides its own RPC — ask the sync to include it.
      if (payload?.tbl?.startsWith("learn_")) learnNudged = true;
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const learn = learnNudged;
        learnNudged = false;
        void runSync(false, learn);
      }, 400);
    };
    setRealtimeStatus("connecting");
    const unsub = subscribeHousehold(householdId, nudge, setRealtimeStatus);
    return () => {
      window.clearTimeout(t);
      setRealtimeStatus("idle");
      unsub();
    };
  }, [householdId, runSync]);

  // Device check-in (Device Management D3) — report this build + last-seen and pop any
  // remote command the parent queued. NOT Plus-gated: device control (Remote Refresh,
  // Identify) must work for every paired wall, not just synced ones. Polls every 30s.
  const deviceSecret = state?.deviceSecret;
  useEffect(() => {
    if (!deviceSecret) return;
    let stopped = false;
    const check = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const res = await fetchDeviceState(deviceSecret);
      if (stopped) return;
      // Remote wipe / lost-device safeguard (§7): the parent removed this device, so the
      // server now rejects its secret. Clear all local data (snapshot, progress, secret,
      // PIN) and return to the pairing screen — the wall can no longer see anything. Only
      // a DEFINITIVE "revoked" does this; transient/offline errors keep the wall working.
      if (res.kind === "revoked") {
        // Remove the sensitive record now via the live DB connection, then scrub everything
        // else (voice clips, localStorage, caches) and reload to a clean pairing screen.
        await clearState();
        await wipeEverythingAndReload();
        return;
      }
      if (res.kind === "error") return;
      const ds = res.state;
      setDeviceLabel(ds.device_label);
      setPaused(ds.paused === true);
      setDeviceSettings((ds.settings as Record<string, unknown>) ?? {});
      if (ds.command === "refresh") {
        void nukeAndReload(); // drops caches/SW + reloads to the latest build
        return;
      }
      if (ds.command === "identify") setIdentifyAt(Date.now());
    };
    void check();
    const id = window.setInterval(check, 30_000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [deviceSecret]);

  // ── Setup / pairing ─────────────────────────────────────────────────────────
  // Build + persist the initial paired state from a pairing result. Shared by the
  // parent-initiated code path (pair) and the Lantern's device-initiated claim (adopt).
  const applyPairResult = useCallback(async (res: PairResult) => {
    const points: Record<string, number> = {};
    const miles: Record<string, number> = {};
    const pace: Record<string, number> = {};
    for (const rw of res.snapshot.rewards) {
      points[rw.child_id] = rw.points_total;
      if (typeof rw.miles === "number") miles[rw.child_id] = rw.miles;
      if (typeof rw.per_day === "number") pace[rw.child_id] = rw.per_day;
    }
    const fresh: KioskState = {
      deviceSecret: res.device_secret,
      householdId: res.household_id,
      kind: res.kind ?? "wall",
      outpostChildId: res.child_id ?? null,
      snapshot: res.snapshot,
      // Adopt an account PIN set in the companion app, if any; otherwise the
      // installer sets a local PIN on the next screen.
      pinHash: res.snapshot.household.parent_pin_hash ?? null,
      lastSync: res.snapshot.server_time ?? null,
      points,
      miles,
      pace,
      progress: {},
      outbox: [],
    };
    await persistState(fresh);
    setState(fresh);
    setStatus("ready");
  }, []);

  const pair = useCallback(async (code: string) => {
    await applyPairResult(await pairDevice(code));
  }, [applyPairResult]);

  // The Lantern's device-initiated flow (HARBOR_LANTERN_DEVICE.md §3): the device already
  // holds its claim result from rpc_lantern_poll, so it adopts it directly (no code entry).
  const adopt = useCallback(async (res: PairResult) => {
    await applyPairResult(res);
  }, [applyPairResult]);

  const setPin = useCallback(
    async (pin: string) => {
      const pinHash = await hashPin(pin);
      update((s) => ({ ...s, pinHash }));
    },
    [update],
  );

  const verifyPin = useCallback(async (pin: string) => {
    const current = stateRef.current;
    if (!current?.pinHash) return true; // no PIN set yet → allow (setup)
    return (await hashPin(pin)) === current.pinHash;
  }, []);

  const unpair = useCallback(async () => {
    await clearState();
    setState(null);
    setStatus("unpaired");
  }, []);

  // ── Kid actions ─────────────────────────────────────────────────────────────
  const completeStep = useCallback(
    (childId: string, step: KioskStep) => {
      update((s) => {
        const today = serviceDay(s); // family-tz day → matches the ledger op_id
        const prog =
          s.progress[childId]?.date === today
            ? s.progress[childId]
            : { date: today, completed: [] };
        if (prog.completed.includes(step.id)) return s; // one-way for the day
        const completed = [...prog.completed, step.id];
        const points = {
          ...s.points,
          [childId]: (s.points[childId] ?? 0) + step.reward_points,
        };
        // Skill Levels (§4.4): completing builds toward fading the next prompt. Advance
        // the streak once per TRUSTED day; at the threshold, fade one level + celebrate.
        // Compassionate — a missed day never demotes (the parent re-scaffolds manually).
        const day = serviceDay(s);
        const skill = { ...(s.skill ?? {}) };
        const key = `${childId}:${step.id}`;
        const cur = skill[key] ?? { streak: 0, level: 0, lastDate: "" };
        let { streak, level } = cur;
        if (cur.lastDate !== day) streak += 1;
        const baseline = step.support_level ?? 1;
        let leveledUp = false;
        if (streak >= SKILL_THRESHOLD && baseline + level < 4) {
          level += 1;
          streak = 0;
          leveledUp = true;
        }
        skill[key] = { streak, level, lastDate: day };
        return {
          ...s,
          progress: { ...s.progress, [childId]: { date: today, completed } },
          points,
          skill,
          lastLevelUp: leveledUp
            ? { childId, stepId: step.id, level: Math.min(4, baseline + level), n: Date.now() }
            : s.lastLevelUp,
          outbox: [
            ...s.outbox,
            {
              kind: "completion",
              // Deterministic key (Edge Cases §1.1): same child+step+day → one award,
              // across devices and re-completes. The day is TRUSTED (§1.2 serviceDay)
              // so a clock change can't mint a new key (frozen when clock is suspect).
              op_id: `${childId}:step:${step.id}:${serviceDay(s)}`,
              child_id: childId,
              step_id: step.id,
              points: step.reward_points,
              created_at: new Date().toISOString(),
            },
            {
              kind: "skill_progress",
              child_id: childId,
              step_id: step.id,
              streak,
              level_earned: level,
              last_date: day,
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [update],
  );

  // Check a chore off for anyone in the family (Harbor 3 · P3). Kids earn its stars right away
  // (the server's ledger confirms); grown-ups never do. Done-state lives in the daily progress
  // (kids) / personProgress (grown-ups) lists, so every screen agrees. An "anyone" chore is the
  // first person's — the server records one per day, and a later pull shows who got it.
  const markChore = useCallback(
    (memberId: string, chore: KioskChore) => {
      update((s) => {
        const today = serviceDay(s); // family-tz day → matches the ledger op_id
        const isKid = s.snapshot.children.some((c) => c.id === memberId);
        const book = isKid ? s.progress : (s.personProgress ?? {});
        const prog = book[memberId]?.date === today ? book[memberId] : { date: today, completed: [] };
        if (prog.completed.includes(chore.id)) return s;
        const nextBook = { ...book, [memberId]: { date: today, completed: [...prog.completed, chore.id] } };
        return {
          ...s,
          ...(isKid
            ? { progress: nextBook, points: { ...s.points, [memberId]: (s.points[memberId] ?? 0) + Math.max(0, chore.points) } }
            : { personProgress: nextBook, doneAt: withStamp(s.doneAt, today, memberId, chore.id, new Date().toISOString()) }),
          outbox: [
            ...s.outbox,
            {
              kind: "chore_mark",
              // Deterministic key (§1.1) on the TRUSTED day (§1.2) — one award per
              // member+chore+day, clock-tamper-resistant (same key the old chore_done used).
              op_id: `${memberId}:chore:${chore.id}:${today}`,
              member_id: memberId,
              chore_id: chore.id,
              day: today,
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [update],
  );
  // A kid's own screens (My Day, Lantern) — the same mark.
  const completeChore = useCallback((childId: string, chore: KioskChore) => markChore(childId, chore), [markChore]);

  // Parent/caregiver completes one of THEIR own routine steps (§4.1). NO points, no
  // rewards — a calm sense of completion + modeling. Done-state lives in personProgress
  // (resets daily), synced as a points-free person_completion for streaks/modeling.
  const completePersonStep = useCallback(
    (personId: string, step: KioskStep) => {
      update((s) => {
        const today = serviceDay(s); // family-tz day → matches the ledger op_id
        const pp = s.personProgress ?? {};
        const prog = pp[personId]?.date === today ? pp[personId] : { date: today, completed: [] };
        if (prog.completed.includes(step.id)) return s; // one-way for the day
        const completed = [...prog.completed, step.id];
        return {
          ...s,
          personProgress: { ...pp, [personId]: { date: today, completed } },
          doneAt: withStamp(s.doneAt, today, personId, step.id, new Date().toISOString()),
          outbox: [
            ...s.outbox,
            {
              kind: "person_completion",
              op_id: `person:${personId}:step:${step.id}:${serviceDay(s)}`,
              person_id: personId,
              step_id: step.id,
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [update],
  );

  // Medication Station (§4.3): log a dose taken. NO points, ever — health isn't a prize.
  // Idempotent per (med, day, time) via a deterministic op_id on the TRUSTED day.
  const takeMedication = useCallback(
    (childId: string, med: KioskMedication, doseTime: string, confirmedBy: "child" | "parent") => {
      update((s) => {
        const day = serviceDay(s);
        const mp = s.medProgress ?? {};
        const prog = mp[childId]?.date === day ? mp[childId] : { date: day, completed: [] };
        const id = `${med.id}:${doseTime}`;
        if (prog.completed.includes(id)) return s;
        return {
          ...s,
          medProgress: { ...mp, [childId]: { date: day, completed: [...prog.completed, id] } },
          outbox: [
            ...s.outbox,
            {
              kind: "med_log",
              op_id: `med:${med.id}:${day}:${doseTime}`,
              child_id: childId,
              medication_id: med.id,
              dose_date: day,
              dose_time: doseTime,
              confirmed_by: confirmedBy,
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [update],
  );

  const checkIn = useCallback(
    (childId: string, feeling: string) => {
      update((s) => ({
        ...s,
        outbox: [
          ...s.outbox,
          {
            kind: "check_in",
            child_id: childId,
            feeling,
            note: null,
            created_at: new Date().toISOString(),
          },
        ],
      }));
    },
    [update],
  );

  // Command §3 — a kid asks a grown-up for something. Points-free; queued for push and
  // synced promptly so the parent gets the notification fast (a DB trigger fans it out).
  const requestSomething = useCallback(
    (childId: string, kind: string, opts?: { amount?: number | null; body?: string | null }) => {
      update((s) => ({
        ...s,
        outbox: [
          ...s.outbox,
          {
            kind: "request",
            op_id: crypto.randomUUID(),
            child_id: childId,
            request_kind: kind,
            amount: opts?.amount ?? null,
            body: opts?.body ?? null,
            created_at: new Date().toISOString(),
          },
        ],
      }));
      // After the queued state has rendered (runSync reads the live state), so the ask goes
      // out now instead of waiting for the next 30s tick.
      window.setTimeout(() => void runSync(), 60);
    },
    [update, runSync],
  );

  // Harbor Learn: a finished lesson is queued locally (so progress, streaks and stickers are
  // right offline) and synced right away — the server records it, marks a matching assignment
  // done, and awards the lesson's stars, which come back in the same sync.
  const finishLesson = useCallback(
    (result: LearnResult) => {
      update((s) => {
        if ((s.learnOutbox ?? []).some((r) => r.op_id === result.op_id)) return s;
        return { ...s, learnOutbox: [...(s.learnOutbox ?? []), result] };
      });
      window.setTimeout(() => void runSync(false, true), 60);
    },
    [update, runSync],
  );

  // Harbor Learn's shells outside lessons: a shop purchase, a new boat look, the daily chest, a
  // golden-fish or set bonus. Queued locally (the balance is right offline), synced right away.
  const learnEvent = useCallback(
    (e: LearnEvent) => {
      update((s) => {
        if ((s.learnEvents ?? []).some((x) => x.op_id === e.op_id)) return s;
        return { ...s, learnEvents: [...(s.learnEvents ?? []), e] };
      });
      window.setTimeout(() => void runSync(false, true), 60);
    },
    [update, runSync],
  );

  // Auto-soften (§9.1.3): after a rough Anchor, run this child at calm intensity
  // for the rest of today (date-stamped; auto-restores tomorrow). Local + offline.
  const softenChild = useCallback(
    (childId: string) => {
      update((s) => ({ ...s, autoSoften: { ...(s.autoSoften ?? {}), [childId]: todayKey() } }));
    },
    [update],
  );

  // Completion streak: count today once when a child finishes their day. Idempotent
  // per day; the gap/reset logic lives in nextStreak. Local + offline.
  const bumpStreak = useCallback(
    (childId: string) => {
      update((s) => {
        const cur = s.streaks?.[childId];
        const next = nextStreak(cur);
        if (cur && cur.lastDate === next.lastDate && cur.count === next.count) return s;
        return { ...s, streaks: { ...(s.streaks ?? {}), [childId]: next } };
      });
    },
    [update],
  );

  // Skipper's AI thought bubbles: fetch a fresh, kid-safe, personalized batch at most once per
  // family day and cache it in IndexedDB for offline display. Plus-gated + graceful (any failure
  // just leaves the built-in curated pool in place). The device secret authenticates (like voice).
  const refreshSkipperLines = useCallback(
    async (childId: string) => {
      const st = stateRef.current;
      if (!st || !childId) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (!st.snapshot.household.plus_active) return; // the AI companion is Plus-only, like sync
      const day = serviceDay(st);
      if (st.skipperLines?.[childId]?.day === day) return; // already have today's batch
      let lines: { text: string; category: string }[] = [];
      try {
        const res = await fetch("/api/ai/skipper", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ device_secret: st.deviceSecret, child_id: childId, date: day }),
        });
        if (!res.ok) return; // auth/transient — retry next mount, keep the curated pool
        const j = (await res.json()) as { lines?: unknown };
        if (Array.isArray(j.lines)) {
          lines = j.lines
            .filter((l): l is { text: string; category?: string } => !!l && typeof (l as { text?: unknown }).text === "string")
            .map((l) => ({ text: String(l.text).slice(0, 140), category: String((l as { category?: string }).category ?? "cheer") }))
            .slice(0, 40);
        }
      } catch {
        return; // offline/transient — curated pool covers it, retry next mount
      }
      // Stamp the day even when empty (AI off) so we don't re-POST all day; it retries tomorrow.
      update((s) => ({ ...s, skipperLines: { ...(s.skipperLines ?? {}), [childId]: { day, lines } } }));
    },
    [update],
  );

  // ── Parent actions ──────────────────────────────────────────────────────────
  const resetDay = useCallback(
    (childId: string) => {
      update((s) => ({
        ...s,
        progress: { ...s.progress, [childId]: { date: serviceDay(s), completed: [] } },
        // Stamp the reset so a cross-device completions pull can't re-add today's checkmarks
        // that this reset just cleared (only completions made AFTER the reset re-appear).
        resetAt: { ...(s.resetAt ?? {}), [childId]: trustedNow(s) },
      }));
    },
    [update],
  );

  // Reset every child's points to zero (parent-PIN gated). Persists server-side via
  // a device-validated RPC (writes a balancing 'reset' row, keeps the ledger), then
  // zeros locally. Needs a connection so it sticks through the next sync.
  const resetPoints = useCallback(async (): Promise<boolean> => {
    const st = stateRef.current;
    if (!st) return false;
    if (typeof navigator !== "undefined" && !navigator.onLine) return false;
    try {
      const { error } = await createClient().rpc("rpc_kiosk_reset_points", { p_secret: st.deviceSecret });
      if (error) return false;
    } catch {
      return false;
    }
    setState((prev) => (prev ? { ...prev, points: {} } : prev));
    return true;
  }, []);

  const redeem = useCallback(
    (childId: string, points: number, reason: string) => {
      update((s) => {
        const have = s.points[childId] ?? 0;
        if (points <= 0 || points > have) return s;
        return {
          ...s,
          points: { ...s.points, [childId]: have - points },
          outbox: [
            ...s.outbox,
            {
              kind: "redemption",
              op_id: crypto.randomUUID(),
              child_id: childId,
              points,
              reason,
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [update],
  );

  // Redeem a parent-defined reward-store item (decrements points only).
  // Stars for time off a grounding (0098): ONE trade, decided by the server (the price, the
  // balance, the half-the-grounding limit). It needs the internet — the end of a grounding is a
  // fact the whole family shares. What was earned a moment ago is sent first, so the balance
  // the server sees includes it.
  const groundTimeOff = useCallback(
    async (childId: string, approved = false): Promise<{ ok: true; tookMin: number; ended: boolean } | { ok: false; reason: string; need?: number }> => {
      const secret = stateRef.current?.deviceSecret;
      if (!secret || (typeof navigator !== "undefined" && !navigator.onLine)) return { ok: false, reason: "offline" };
      try {
        await runSync();
        const res = await fetch("/api/kiosk/time-off", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ secret, childId, opId: crypto.randomUUID(), approved }),
        });
        const j = (await res.json()) as { ok?: boolean; reason?: string; need?: number; tookMin?: number; endsAt?: string | null; ended?: boolean; earnedBackMin?: number | null; points?: number };
        if (!res.ok || !j.ok) return { ok: false, reason: j.reason ?? "failed", need: j.need };
        update((s) => ({
          ...s,
          points: { ...s.points, [childId]: j.points ?? s.points[childId] ?? 0 },
          snapshot: {
            ...s.snapshot,
            groundings: (s.snapshot.groundings ?? []).map((g) =>
              g.child_id === childId && g.status === "active" && g.ends_at ? { ...g, ends_at: j.endsAt ?? g.ends_at, earned_back_min: j.earnedBackMin ?? (g.earned_back_min ?? 0) + (j.tookMin ?? 0) } : g,
            ),
          },
        }));
        void runSync();
        return { ok: true, tookMin: j.tookMin ?? 0, ended: j.ended === true };
      } catch {
        return { ok: false, reason: "offline" };
      }
    },
    [update, runSync],
  );

  const redeemStoreItem = useCallback(
    (childId: string, item: KioskStoreItem) => {
      update((s) => {
        const have = s.points[childId] ?? 0;
        if (item.cost_points <= 0 || item.cost_points > have) return s;
        return {
          ...s,
          points: { ...s.points, [childId]: have - item.cost_points },
          outbox: [
            ...s.outbox,
            {
              kind: "redemption",
              op_id: crypto.randomUUID(),
              child_id: childId,
              points: item.cost_points,
              reason: item.label,
              label: item.label,
              store_item_id: item.id,
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [update],
  );

  // Shared lists: optimistic add/check, synced via the guarded list_ops push.
  const addListItem = useCallback(
    (name: string, opts?: { category?: string | null; list_kind?: string; list_id?: string | null }) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      update((s) => {
        const client_id = crypto.randomUUID();
        const list = opts?.list_id ? (s.snapshot.lists ?? []).find((l) => l.id === opts.list_id) : null;
        const item: KioskListItem = {
          id: client_id,
          list_id: list?.id ?? null,
          list_kind: list ? (list.kind === "custom" ? "custom" : list.kind) : (opts?.list_kind ?? "grocery"),
          name: trimmed,
          category: opts?.category ?? null,
          quantity: null,
          checked: false,
          added_by_label: "Wall",
          sort_order: 999,
        };
        return {
          ...s,
          snapshot: {
            ...s.snapshot,
            list_items: [...(s.snapshot.list_items ?? []), item],
          },
          outbox: [
            ...s.outbox,
            {
              kind: "list_add",
              client_id,
              name: trimmed,
              category: opts?.category ?? null,
              list_kind: item.list_kind === "custom" ? "todo" : item.list_kind,
              list_id: item.list_id ?? null,
              added_by_label: "Wall",
              created_at: new Date().toISOString(),
            },
          ],
        };
      });
    },
    [update],
  );

  const checkListItem = useCallback(
    (id: string, checked: boolean) => {
      update((s) => ({
        ...s,
        snapshot: {
          ...s.snapshot,
          list_items: (s.snapshot.list_items ?? []).map((li) =>
            li.id === id ? { ...li, checked } : li,
          ),
        },
        outbox: [
          ...s.outbox,
          { kind: "list_check", id, checked, created_at: new Date().toISOString() },
        ],
      }));
    },
    [update],
  );

  // Slips (0100). A kid says one is made right: marked here at once (it works offline) and
  // sent with the next sync, promptly, so a thing waiting on it in the bin comes back.
  const fixSlip = useCallback(
    (id: string) => {
      update((s) => {
        const at = new Date(trustedNow(s)).toISOString();
        const slip = (s.snapshot.slips ?? []).find((x) => x.id === id);
        if (!slip || slip.fixed_at || !slip.fix) return s;
        return {
          ...s,
          snapshot: { ...s.snapshot, slips: (s.snapshot.slips ?? []).map((x) => (x.id === id ? { ...x, fixed_at: at, fixed_by: "kid" } : x)) },
          outbox: [...s.outbox, { kind: "slip_fix", op_id: crypto.randomUUID(), id, created_at: at }],
        };
      });
      window.setTimeout(() => void runSync(), 60);
    },
    [update, runSync],
  );
  // A grown-up logs one at the wall, behind the PIN. The words come from the family's own rule
  // when it names one (the server reads them again from its own copy).
  const addSlip = useCallback(
    (childId: string, what: { rule_id?: string | null; label: string; emoji?: string | null; fix?: string | null; level?: number | null }) => {
      const label = what.label.trim().slice(0, 80);
      if (!label) return;
      update((s) => {
        const at = new Date(trustedNow(s)).toISOString();
        const id = crypto.randomUUID();
        const fix = (what.fix ?? "").trim().slice(0, 120) || SLIP_FIX_DEFAULT;
        const level = what.level === 3 ? 3 : what.level === 2 ? 2 : 1;
        return {
          ...s,
          snapshot: {
            ...s.snapshot,
            slips: [...(s.snapshot.slips ?? []), { id, child_id: childId, rule_id: what.rule_id ?? null, label, emoji: what.emoji ?? null, fix, level, happened_at: at, fixed_at: null, via: "wall" }],
          },
          outbox: [...s.outbox, { kind: "slip_add", op_id: crypto.randomUUID(), id, child_id: childId, rule_id: what.rule_id ?? null, label, emoji: what.emoji ?? null, fix, level, created_at: at }],
        };
      });
      window.setTimeout(() => void runSync(), 60);
    },
    [update, runSync],
  );

  // Remove one item, or clear a list's checked-off items (Harbor 3 · P4a).
  const removeListItem = useCallback(
    (id: string) => {
      update((s) => ({
        ...s,
        snapshot: { ...s.snapshot, list_items: (s.snapshot.list_items ?? []).filter((li) => li.id !== id) },
        outbox: [...s.outbox, { kind: "list_remove", id, created_at: new Date().toISOString() }],
      }));
    },
    [update],
  );
  const clearCheckedItems = useCallback(
    (listId: string) => {
      update((s) => ({
        ...s,
        snapshot: {
          ...s.snapshot,
          list_items: (s.snapshot.list_items ?? []).filter((li) => !(li.checked && li.list_id === listId)),
        },
        outbox: [...s.outbox, { kind: "list_clear", list_id: listId, created_at: new Date().toISOString() }],
      }));
    },
    [update],
  );

  return {
    state,
    status,
    online,
    syncStatus,
    lastSync: state?.lastSync ?? null,
    // Sync-health (Real-Time §8) — surfaced in the Debug panel.
    realtimeStatus,
    lastNudgeAt,
    lastPropagationMs,
    outboxDepth: state?.outbox.length ?? 0,
    deadLetterDepth: state?.deadLetter?.length ?? 0,
    clockSuspect: state?.clockSuspect ?? false,
    // Device Management D3 — remote control signals for the shell.
    identifyAt,
    deviceLabel,
    paused,
    deviceSettings,
    pair,
    adopt,
    setPin,
    verifyPin,
    unpair,
    completeStep,
    completeChore,
    markChore,
    completePersonStep,
    takeMedication,
    checkIn,
    softenChild,
    bumpStreak,
    requestSomething,
    finishLesson,
    learnEvent,
    refreshSkipperLines,
    resetDay,
    resetPoints,
    redeem,
    redeemStoreItem,
    groundTimeOff,
    fixSlip,
    addSlip,
    addListItem,
    removeListItem,
    clearCheckedItems,
    checkListItem,
    syncNow: runSync,
  };
}
