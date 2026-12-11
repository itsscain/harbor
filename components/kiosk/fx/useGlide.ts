"use client";

import { useLayoutEffect, useRef } from "react";

/** A selection marker that glides to whatever is chosen (the rail, segmented controls, tabs).
 *  Put `host` on the positioned container, `pill` on an absolutely-placed span inside it, and
 *  `data-glide={key}` on each option. The first placement (and any resize) snaps; a change of
 *  `active` glides. */
export function useGlide<H extends HTMLElement = HTMLDivElement>(active: string | null) {
  const host = useRef<H>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const h = host.current;
    const p = pill.current;
    if (!h || !p) return;
    const place = (snap: boolean) => {
      const el = active == null ? null : h.querySelector<HTMLElement>(`[data-glide="${CSS.escape(active)}"]`);
      if (!el || el.offsetWidth === 0) {
        p.style.opacity = "0";
        placed.current = false;
        return;
      }
      if (snap) p.style.transitionDuration = "0ms";
      p.style.opacity = "1";
      p.style.width = `${el.offsetWidth}px`;
      p.style.height = `${el.offsetHeight}px`;
      p.style.transform = `translate3d(${el.offsetLeft}px, ${el.offsetTop}px, 0)`;
      if (snap) {
        void p.offsetWidth; // commit the snap before transitions come back on
        p.style.transitionDuration = "";
      }
      placed.current = true;
    };
    const glided = placed.current ? performance.now() : 0;
    place(!placed.current);
    if (typeof ResizeObserver === "undefined") return;
    // Rows that grow or shrink as the choice moves: follow them instead of jumping there.
    const ro = new ResizeObserver(() => place(performance.now() - glided > 900));
    ro.observe(h);
    return () => ro.disconnect();
  }, [active]);
  return { host, pill };
}
