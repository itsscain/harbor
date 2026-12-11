"use client";

import { flushSync } from "react-dom";

type VTDocument = Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };

/** Where the last touch landed — a kid's world opens out of the face that was tapped. */
let lastTouch: { x: number; y: number } | null = null;
if (typeof window !== "undefined") {
  window.addEventListener(
    "pointerdown",
    (e) => {
      lastTouch = { x: e.clientX, y: e.clientY };
    },
    { capture: true, passive: true },
  );
}

/** True when the person (or their device) has asked for stillness. */
export function wantsStillness(): boolean {
  if (typeof window === "undefined") return true;
  return document.documentElement.dataset.motion === "still" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Move between worlds: `open` grows the new screen out of the touch like a porthole, `close`
 * lets it shrink away again. Uses the browser's View Transitions (the old screen is a still
 * picture, so it's cheap); everywhere else — and whenever stillness is asked for — it just
 * switches.
 */
export function moveScreens(kind: "open" | "close", apply: () => void) {
  const doc = document as VTDocument;
  if (!doc.startViewTransition || wantsStillness() || document.visibilityState !== "visible") {
    apply();
    return;
  }
  const root = document.documentElement;
  const x = lastTouch?.x ?? window.innerWidth / 2;
  const y = lastTouch?.y ?? window.innerHeight / 2;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty("--vt-x", `${Math.round(x)}px`);
  root.style.setProperty("--vt-y", `${Math.round(y)}px`);
  root.style.setProperty("--vt-r", `${Math.ceil(reach) + 8}px`);
  root.dataset.vt = kind;
  let applied = false;
  const run = () => {
    if (applied) return;
    applied = true;
    flushSync(apply);
  };
  try {
    const t = doc.startViewTransition(run);
    void t.finished
      .catch(() => {})
      .finally(() => {
        delete root.dataset.vt;
      });
  } catch {
    delete root.dataset.vt;
    run();
  }
}

/** A photo grows out of its place in the grid to fill the wall (`open`), or shrinks back into it
 *  (`close`). `tile` finds its place; the big copy wears the `zoom-photo` name while it's up. */
export function zoomPhoto(kind: "open" | "close", tile: () => HTMLElement | null, apply: () => void) {
  const doc = document as VTDocument;
  if (!doc.startViewTransition || wantsStillness() || document.visibilityState !== "visible") {
    apply();
    return;
  }
  const root = document.documentElement;
  const wear = (on: boolean) => {
    const el = tile();
    if (el) el.style.viewTransitionName = on ? "zoom-photo" : "";
  };
  if (kind === "open") wear(true);
  root.dataset.vt = "zoom";
  let applied = false;
  const run = () => {
    if (applied) return;
    applied = true;
    if (kind === "open") wear(false);
    flushSync(apply);
    if (kind === "close") wear(true);
  };
  const tidy = () => {
    delete root.dataset.vt;
    wear(false);
  };
  try {
    const t = doc.startViewTransition(run);
    void t.finished.catch(() => {}).finally(tidy);
  } catch {
    tidy();
    run();
  }
}
