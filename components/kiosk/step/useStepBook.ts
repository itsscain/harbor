"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild, KioskRoutine, KioskStep } from "@/lib/kiosk/types";
import { afterStep } from "@/lib/kiosk/routineDay";
import { reportGroundedDayDone } from "@/lib/kiosk/groundedDone";
import { ageBand, GROUNDED_DAY_DONE, GROUNDED_ROUTINE_DONE, GROUNDED_STEP, pickLine } from "@/lib/kiosk/coach";
import { cheer, doneLine, feedback } from "@/lib/kiosk/feedback";
import { serviceDay } from "@/lib/kiosk/time";

type Kiosk = ReturnType<typeof useKiosk>;

/** How long something ticked can be taken back. */
export const UNDO_MS = 5000;
/** A card rests this long after a tick (the check drawing itself), so mashing doesn't win. */
export const REST_MS = 1300;
/** Two ticks closer together than this is a rush: nobody gets dressed in ten seconds… */
export const RUSH_GAP_MS = 10_000;
/** …so the button asks to be HELD (fx/HoldButton) until this long has gone by without one.
 *  It never refuses and never scolds: it just makes each tick something they mean. */
export const RUSH_CALM_MS = 20_000;

/** Something a kid just ticked that isn't saved yet. */
export type Pending = {
  childId: string;
  /** The step's (or chore's) id. */
  id: string;
  step: KioskStep | null;
  /** Stars it earns. */
  points: number;
  /** Everything done today, counting this. */
  done: string[];
  routineDone: boolean;
  dayDone: boolean;
  grounded: boolean;
  /** What the wall says about it. */
  line: string;
  save: (k: Kiosk) => void;
};

/** What each kid just ticked. It waits a few seconds before it's saved, so a wrong tap can be
 *  taken back; leaving the screen (or the wall going to the background) saves it. */
export function useStepBook(kiosk: Kiosk) {
  const [pending, setPending] = useState<Record<string, Pending>>({});
  // Who is ticking in a rush right now (their button wants a hold).
  const [rushing, setRushing] = useState<Record<string, true>>({});
  const pace = useRef(new Map<string, { last: number; calm: number }>());
  const noteTick = useCallback((childId: string) => {
    const n = Date.now();
    const was = pace.current.get(childId);
    const hurried = !!was && (n - was.last < RUSH_GAP_MS || was.calm !== 0);
    if (was) window.clearTimeout(was.calm);
    let calm = 0;
    if (hurried) {
      setRushing((m) => (m[childId] ? m : { ...m, [childId]: true }));
      calm = window.setTimeout(() => {
        const cur = pace.current.get(childId);
        if (cur) cur.calm = 0;
        setRushing((m) => {
          if (!m[childId]) return m;
          const next = { ...m };
          delete next[childId];
          return next;
        });
      }, RUSH_CALM_MS);
    }
    pace.current.set(childId, { last: n, calm });
  }, []);
  // The map is the truth (timers outlive renders); the state above is what's on screen.
  const book = useRef(new Map<string, { p: Pending; t: number }>());
  const live = useRef(kiosk);
  useEffect(() => {
    live.current = kiosk;
  }, [kiosk]);

  const drop = useCallback((childId: string) => {
    const e = book.current.get(childId);
    if (e) window.clearTimeout(e.t);
    book.current.delete(childId);
    setPending((m) => {
      if (!m[childId]) return m;
      const next = { ...m };
      delete next[childId];
      return next;
    });
    return e?.p ?? null;
  }, []);
  const commit = useCallback(
    (childId: string) => {
      const p = drop(childId);
      if (p) p.save(live.current);
    },
    [drop],
  );
  useEffect(() => {
    const b = book.current;
    const settle = () => {
      if (document.visibilityState === "hidden") for (const id of [...b.keys()]) commit(id);
    };
    document.addEventListener("visibilitychange", settle);
    const paces = pace.current;
    return () => {
      document.removeEventListener("visibilitychange", settle);
      for (const { calm } of paces.values()) window.clearTimeout(calm);
      for (const { p, t } of b.values()) {
        window.clearTimeout(t);
        p.save(live.current);
      }
      b.clear();
    };
  }, [commit]);

  /** Tick something. The one before it is settled now; `now` saves this one at once too. */
  const add = useCallback(
    (p: Pending, now = false) => {
      commit(p.childId);
      if (!now) noteTick(p.childId); // (a grown-up's PIN said yes: that one isn't a rush)
      if (now) {
        p.save(live.current);
        return;
      }
      const t = window.setTimeout(() => commit(p.childId), UNDO_MS);
      book.current.set(p.childId, { p, t });
      setPending((m) => ({ ...m, [p.childId]: p }));
    },
    [commit, noteTick],
  );

  /** Tick a routine step. `ok`: a grown-up's PIN said yes — saved right away, no take-backs. */
  const finishStep = useCallback(
    (kid: { child: KioskChild; routine: KioskRoutine; grounded: boolean }, step: KioskStep, already: readonly string[], ok = false): Pending | null => {
      const s = live.current.state;
      if (!s) return null;
      const childId = kid.child.id;
      const done = [...already, step.id];
      const after = afterStep(s, childId, kid.routine, done);
      const line = !kid.grounded
        ? after.routineDone
          ? doneLine()
          : cheer()
        : after.dayDone
          ? GROUNDED_DAY_DONE
          : after.routineDone
            ? pickLine(GROUNDED_ROUTINE_DONE)
            : pickLine(GROUNDED_STEP[ageBand(kid.child.birthday, serviceDay(s))]);
      const p: Pending = {
        childId,
        id: step.id,
        step,
        points: step.reward_points,
        done,
        ...after,
        grounded: kid.grounded,
        line,
        save: (k) => {
          k.completeStep(childId, step);
          if (after.routineDone) k.bumpStreak(childId);
          if (kid.grounded && after.dayDone) reportGroundedDayDone(k, childId);
        },
      };
      add(p, ok);
      return p;
    },
    [add],
  );

  const undo = useCallback(
    (childId: string) => {
      drop(childId);
      feedback("undo");
    },
    [drop],
  );

  return { pending, rushing, add, finishStep, undo };
}
