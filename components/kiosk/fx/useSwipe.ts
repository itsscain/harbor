"use client";

import { useRef, type MouseEvent, type PointerEvent } from "react";
import { feedback } from "@/lib/kiosk/feedback";

/** A sideways swipe turns the page: `turn(1)` = on to the next one, `turn(-1)` = back. Spread what
 *  it returns on the page, and give anything that scrolls up and down inside it
 *  `touch-action: pan-y` (so a sideways drag is ours). The tap that ends a swipe isn't a tap. */
export function useSwipe(turn: (dir: 1 | -1) => void) {
  const from = useRef<{ id: number; x: number; y: number; t: number } | null>(null);
  const turned = useRef(-1000);
  return {
    onPointerDown: (e: PointerEvent) => {
      from.current = e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    },
    onPointerCancel: () => {
      from.current = null;
    },
    onPointerUp: (e: PointerEvent) => {
      const s = from.current;
      from.current = null;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(e.clientY - s.y) * 1.8 || e.timeStamp - s.t > 800) return;
      turned.current = e.timeStamp;
      feedback("tab-switch");
      turn(dx < 0 ? 1 : -1);
    },
    onClickCapture: (e: MouseEvent) => {
      if (e.timeStamp - turned.current < 400) e.stopPropagation();
    },
  };
}
