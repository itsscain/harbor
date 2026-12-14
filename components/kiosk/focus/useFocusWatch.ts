"use client";

import { useEffect, useRef } from "react";
import type { useKiosk } from "../useKiosk";
import { doneToday } from "@/lib/lantern/day";
import { kidNow, stepPlan } from "@/lib/kiosk/routineDay";
import { effectiveSchedule } from "@/lib/kiosk/schedule";
import { withinWindow } from "@/lib/kiosk/calendar";
import { serviceDay, trustedNow, tzOf } from "@/lib/kiosk/time";
import { spoken } from "@/lib/kiosk/steps";
import { play, speak } from "@/lib/kiosk/feedback";
import { focusPhase, focusTells, focusTimes, minutesOn, stepAllowMin } from "@/lib/kiosk/focus";
import { claimTell, dropClock, ensureClock, focusClocks, holdClock, isStarted, lastFinishedAt, ringClock, toldClock } from "@/lib/kiosk/focusClock";

type Kiosk = ReturnType<typeof useKiosk>;

/** Two bells never talk over each other: the second waits this long. */
const BETWEEN_BELLS_MS = 6000;
/** After a calm-down, this long before a bell. */
const AFTER_CALM_MS = 90_000;
/** A tick isn't saved for a few seconds (it can be undone); the next step's time waits for it. */
const SETTLE_MS = 8000;

/** The bell for kids with ADHD support (lib/kiosk/focus.ts), whatever the wall is showing.
 *
 *  It keeps each kid's step timed, rings when the time is used up and says the step again (its
 *  card lights up, so it's plain whose it is), three times at most, then tells a grown-up's phone once.
 *  The screens only draw what it decides (the ring, "Still going"). Nothing rings for a routine
 *  a kid hasn't started, in the wall's quiet hours (`quiet`), or while someone is taking a
 *  breath (`hush`). */
export function useFocusWatch(kiosk: Kiosk, opts: { quiet: boolean; hush: boolean; /** The bell just rang for this kid (not in quiet hours). */ onRing?: (childId: string) => void }) {
  const live = useRef({ kiosk, opts });
  useEffect(() => {
    live.current = { kiosk, opts };
  });
  const any = (kiosk.state?.snapshot.children ?? []).some((c) => focusTimes(c));

  useEffect(() => {
    if (!any) return;
    let spokeAt = 0;
    const tick = () => {
      const { kiosk: k, opts: o } = live.current;
      const state = k.state;
      if (!state) return;
      const now = Date.now();
      const day = serviceDay(state);
      const tz = tzOf(state);
      for (const child of state.snapshot.children) {
        const on = focusTimes(child);
        const c = focusClocks().get(child.id);
        const done = doneToday(state, child.id);
        if (c) {
          const step = state.snapshot.steps.find((s) => s.id === c.stepId);
          const routine = state.snapshot.routines.find((r) => r.id === c.routineId);
          const w = routine ? effectiveSchedule(routine, child.id, state.snapshot) : null;
          const shut = !!w && !!(w.start_time || w.end_time) && !withinWindow(w, trustedNow(state), tz);
          // Not theirs to do any more: done (here, or on a phone), a new day, its time has closed.
          if (!on || !step || !routine || shut || done.includes(c.stepId) || !c.key.startsWith(`${day}:`)) {
            dropClock(child.id);
            continue;
          }
          const phase = focusPhase(c, now);
          if (phase === "ask") {
            const inCorner = (state.snapshot.corners ?? []).some((x) => x.child_id === child.id && x.status === "active");
            // Someone is taking a breath (the calm corner, a break): no bell now, and not the
            // second it's over either.
            if (o.hush || inCorner) {
              holdClock(child.id, AFTER_CALM_MS, now);
              continue;
            }
            if (now - spokeAt < BETWEEN_BELLS_MS) continue; // it rings in a moment instead
            spokeAt = now;
            ringClock(child.id, now);
            const s = (child.settings ?? {}) as Record<string, unknown>;
            const sound = s.sound !== false && !o.quiet;
            play("bell", sound, 0.85);
            if (!o.quiet) o.onRing?.(child.id);
            // (The step's own line, so it's the recorded Harbor voice wherever there is one. A
            // name in front would be words nobody recorded: the tablet's own voice, or silence.)
            if (sound && s.readAloud !== false) window.setTimeout(() => speak(spoken(step)), 950);
          } else if (phase === "tell") {
            toldClock(child.id);
            if (focusTells(child) && claimTell(day, child.id, c.routineId)) k.requestSomething(child.id, "focus_stuck", { amount: minutesOn(c, now), body: step.label });
          }
          continue;
        }
        if (!on || now - lastFinishedAt(child.id) < SETTLE_MS) continue;
        // No clock yet: a kid who has begun the routine that's open now gets one for their next
        // step, even when nobody has their card on screen (the wall is on another tab).
        const kn = kidNow(state, child);
        if (!kn || kn.finished) continue;
        if (!isStarted(day, child.id, kn.routine.id) && !kn.steps.some((s) => done.includes(s.id))) continue;
        const next = stepPlan(kn.steps, done).now;
        const allow = next ? stepAllowMin(next, { closesIn: kn.closesIn, left: kn.steps.filter((s) => !done.includes(s.id)).length }) : null;
        if (next && allow != null) ensureClock({ key: `${day}:${child.id}:${next.id}`, childId: child.id, stepId: next.id, routineId: kn.routine.id, allowMin: allow }, now);
      }
    };
    const id = window.setInterval(tick, 2000);
    return () => window.clearInterval(id);
  }, [any]);
}
