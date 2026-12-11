"use client";

import { useCallback, useState } from "react";

/** How big something is on screen: measured as it goes up (before the first paint) and again
 *  whenever it changes. `const [ref, box] = useBox()` — `box` is null until it's on screen. */
export function useBox<T extends HTMLElement = HTMLDivElement>() {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const measure = () => setBox((b) => (b && b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}
