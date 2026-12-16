"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild } from "@/lib/kiosk/types";
import { childColor } from "@/lib/kiosk/colors";
import { useLearnModule } from "../learn/lazy";
import { LittleBoat } from "../Voyage";

type Kiosk = ReturnType<typeof useKiosk>;

/** Draws a kid's boat at a size. */
export type KidBoats = (child: KioskChild, size: number) => ReactNode;

/**
 * Each kid's OWN boat on Today (the one they built in the Shipyard): docked on their spot, and out
 * on the lane while a routine is open. Until the Learn code has loaded (it's fetched quietly), or
 * with Learn switched off, it's a small boat in their color.
 */
export function useKidBoats(kiosk: Kiosk): KidBoats {
  const learn = useLearnModule(false);
  const state = kiosk.state;
  const children = state?.snapshot.children;
  const snap = state?.learn;
  const outbox = state?.learnOutbox;
  const events = state?.learnEvents;
  // (A look only changes when Learn's own data does, so it isn't worked out again on every tick.)
  const looks = useMemo(() => {
    const m = new Map<string, ReturnType<NonNullable<typeof learn>["kidLearnView"]>["kid"]["look"]>();
    if (!learn || !state) return m;
    for (const c of children ?? []) {
      try {
        m.set(c.id, learn.kidLearnView(state, c).kid.look);
      } catch {
        /* a look that won't read: the little boat instead */
      }
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learn, children, snap, outbox, events]);
  const Boat = learn?.SideBoat;
  return useCallback(
    (child, size) => {
      const look = looks.get(child.id);
      if (Boat && look) return <Boat look={look} size={size} bob={false} still />;
      return (
        <span className="block" style={{ width: size, height: size }}>
          <LittleBoat tone={childColor(child)} uid={`today-${child.id}-${size}`} />
        </span>
      );
    },
    [Boat, looks],
  );
}
