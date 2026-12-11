"use client";

import { useEffect, useRef } from "react";

/** Every touch on the wall lands on water: a soft ring of light spreads from the fingertip.
 *  One listener and one fixed layer for the whole wall (transform + opacity only, never more
 *  than a few drops at once). A drop takes the color of the nearest `data-tint` — a kid's card
 *  ripples in that kid's color. Harbor Learn has its own touch effects, so it sits this out. */
export function TouchWater() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = host.current;
    if (!layer) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timers = new Set<number>();
    const onDown = (e: PointerEvent) => {
      if (still.matches || document.documentElement.dataset.motion === "still" || layer.childElementCount > 5) return;
      const el = e.target as Element | null;
      if (!el || el.closest(".learn-root, [data-no-water]")) return;
      const drop = document.createElement("span");
      drop.className = "touch-water";
      drop.style.left = `${e.clientX}px`;
      drop.style.top = `${e.clientY}px`;
      const tint = el.closest<HTMLElement>("[data-tint]")?.dataset.tint;
      if (tint) drop.style.setProperty("--drop", tint);
      layer.appendChild(drop);
      const t = window.setTimeout(() => {
        drop.remove();
        timers.delete(t);
      }, 900);
      timers.add(t);
    };
    window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", onDown, { capture: true } as EventListenerOptions);
      for (const t of timers) window.clearTimeout(t);
      layer.replaceChildren();
    };
  }, []);
  return <div ref={host} aria-hidden className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" />;
}
