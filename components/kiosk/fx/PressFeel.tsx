"use client";

import { useEffect } from "react";

const TAPPABLE = "button, a[href], summary, [role=button], [role=switch], [role=tab], [role=radio], [role=option], .kiosk-tap";
/* --spring-pop, spelled out: an animation made from script can't read a CSS variable. */
const SPRING =
  "linear(0, 0.055, 0.185, 0.349, 0.517, 0.67, 0.8, 0.9, 0.973, 1.021, 1.049, 1.061, 1.063, 1.057, 1.048, 1.037, 1.027, 1.018, 1.01, 1.005, 1, 0.998, 0.997, 0.996, 0.996, 0.997, 0.997, 0.998, 1)";

/** Everything you can tap gives a little under the finger and springs back when you let go:
 *  one listener for the whole wall, so no button can forget to. It moves the `scale` property
 *  alone (never `transform`), so it adds to whatever a control already does, and it presses a
 *  big card less far than a small button (the edge never travels more than a few pixels).
 *  Quiet when Movement is "still" or the tablet asks for less motion. Controls that already
 *  press themselves (`.pressable`, the phone's `.tap`) and Harbor Learn are left alone. */
export function PressFeel() {
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    let held: { el: HTMLElement; anim: Animation; by: number } | null = null;

    const release = () => {
      const h = held;
      if (!h) return;
      held = null;
      let from = 1 - h.by;
      const now = Number(getComputedStyle(h.el).scale);
      if (Number.isFinite(now) && now > 0) from = now;
      h.anim.cancel();
      if (!h.el.isConnected) return;
      try {
        h.el.animate([{ scale: from }, { scale: 1 }], { duration: 480, easing: SPRING });
      } catch {
        h.el.animate([{ scale: from }, { scale: 1 }], { duration: 380, easing: "cubic-bezier(0.3, 1.3, 0.6, 1)" });
      }
    };
    const down = (e: PointerEvent) => {
      if (e.button > 0 || still.matches || root.dataset.motion === "still") return;
      const el = (e.target as Element | null)?.closest<HTMLElement>(TAPPABLE);
      if (!el || el.matches(":disabled, [aria-disabled='true'], .pressable, .tap, [data-no-press]") || el.closest(".learn-root, [data-no-press]")) return;
      const b = el.getBoundingClientRect();
      const big = Math.max(b.width, b.height);
      // Not a speck, and not a whole screen (the resting wall is one big button).
      if (big < 24 || (b.width > window.innerWidth * 0.8 && b.height > window.innerHeight * 0.6)) return;
      release();
      const by = Math.min(0.034, 6 / big);
      try {
        const anim = el.animate([{ scale: 1 }, { scale: 1 - by }], { duration: 110, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)", fill: "forwards" });
        held = { el, anim, by };
      } catch {
        /* a browser that can't animate `scale`: the touch still ripples (TouchWater) */
      }
    };
    const opts = { capture: true, passive: true } as const;
    window.addEventListener("pointerdown", down, opts);
    window.addEventListener("pointerup", release, opts);
    window.addEventListener("pointercancel", release, opts);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("pointerdown", down, opts as EventListenerOptions);
      window.removeEventListener("pointerup", release, opts as EventListenerOptions);
      window.removeEventListener("pointercancel", release, opts as EventListenerOptions);
      window.removeEventListener("blur", release);
      held?.anim.cancel();
    };
  }, []);
  return null;
}
