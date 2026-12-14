"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";

// The moving parts of being shown around (the wall's tour, a kid's first time): find a named part
// of the screen, glide one soft lens onto it while the rest dims, and stand a card beside it.

export type Box = { x: number; y: number; w: number; h: number };
export type Side = "right" | "left" | "below" | "above" | "inside" | "center";

/** Where a named part of the wall is right now: the union of everything matching `selector`
 *  (`first` = only the first match — one door out of a row of them). */
export function measure(selector: string, first = false): Box | null {
  const root = document.querySelector(".kiosk-root") ?? document.body;
  let l = Infinity;
  let t = Infinity;
  let r = -Infinity;
  let b = -Infinity;
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    const q = el.getBoundingClientRect();
    if (q.width < 2 || q.height < 2) continue;
    l = Math.min(l, q.left);
    t = Math.min(t, q.top);
    r = Math.max(r, q.right);
    b = Math.max(b, q.bottom);
    if (first) break;
  }
  if (!Number.isFinite(l)) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // (A part that runs off the screen is lit only where it can be seen.)
  l = Math.max(0, l);
  t = Math.max(0, t);
  r = Math.min(vw, r);
  b = Math.min(vh, b);
  if (r - l < 2 || b - t < 2) return null;
  return { x: Math.round(l), y: Math.round(t), w: Math.round(r - l), h: Math.round(b - t) };
}

const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

/** Follow a named part of the screen. `key` changes when the screen under it does (a step, a tab):
 *  things settle for a moment after that, so it looks again a few times. */
export function useSpot(selector: string | null, key: unknown, first = false): { box: Box | null; looked: boolean } {
  const [state, setState] = useState<{ box: Box | null; looked: boolean; key: unknown }>({ box: null, looked: false, key });
  useEffect(() => {
    let alive = true;
    const read = () => {
      if (!alive) return;
      const next = selector ? measure(selector, first) : null;
      setState((was) => (was.looked && was.key === key && same(was.box, next) ? was : { box: next, looked: true, key }));
    };
    const raf = requestAnimationFrame(read);
    const settle = [140, 360, 700, 1100, 1800].map((ms) => window.setTimeout(read, ms));
    window.addEventListener("resize", read);
    window.addEventListener("scroll", read, true);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      settle.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("resize", read);
      window.removeEventListener("scroll", read, true);
    };
  }, [selector, key, first]);
  // (For the instant between one step and the next being found, the lens and the card stay where
  // they were: they glide from there, instead of blinking away and back.)
  return { box: state.box, looked: state.looked };
}

/** The lens: a clear window onto one part of the screen; everything else dims. With nothing to
 *  point at it closes to a point in the middle, so the whole screen is dim. */
export function Lens({ box, pad = 8, radius = 26 }: { box: Box | null; pad?: number; radius?: number }) {
  const style: CSSProperties = box
    ? { transform: `translate3d(${box.x - pad}px, ${box.y - pad}px, 0)`, width: box.w + pad * 2, height: box.h + pad * 2, borderRadius: radius }
    : { transform: "translate3d(50vw, 50vh, 0)", width: 0, height: 0, borderRadius: radius };
  return <div className="tour__lens" data-empty={!box || undefined} style={style} aria-hidden />;
}

type Place = { x: number; y: number; side: Side; caret: number };

/** Where the card stands for a part at `box`: beside it when there's room (a small part), inside
 *  its bottom corner when the part is most of the screen, in the middle when there's no part. */
export function place(box: Box | null, card: { w: number; h: number }, vp: { w: number; h: number }, prefer?: Side | Side[]): Place {
  if (!box || prefer === "center") return { x: Math.round((vp.w - card.w) / 2), y: Math.round((vp.h - card.h) / 2), side: "center", caret: 0 };
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  // Is there room on a side, with this much air between the part and the card (g) and between
  // the card and the edge of the screen (e)?
  const room = (s: Side, g: number, e: number) =>
    s === "right" ? box.x + box.w + g + card.w + e <= vp.w : s === "left" ? box.x - g - card.w - e >= 0 : s === "below" ? box.y + box.h + g + card.h + e <= vp.h : s === "above" ? box.y - g - card.h - e >= 0 : false;
  const big = box.w * box.h > vp.w * vp.h * 0.42;
  // One side asked for: try it, then the usual order. A list: exactly that order (the last one is
  // taken even when it's a squeeze: it's the side that hides the least).
  const listed = Array.isArray(prefer);
  const order: Side[] = listed ? prefer : prefer && prefer !== "inside" ? [prefer, "right", "below", "above", "left"] : ["right", "below", "above", "left"];
  // Comfortably first; then, on a small screen, a snug fit beats the last resort (for a list,
  // its last side: the one that may hide something that matters).
  const tries = listed ? order.slice(0, -1) : order;
  const last: Side = listed ? order[order.length - 1] : "inside";
  const comfy = tries.find((s) => room(s, 24, 18));
  const snug = comfy ? undefined : tries.find((s) => room(s, 14, 8));
  const side = big || prefer === "inside" ? "inside" : (comfy ?? snug ?? last);
  const gap = comfy ? 24 : 14; // between the part and the card
  const m = comfy ? 18 : 8; // keep off the edges
  const clampX = (x: number) => Math.max(m, Math.min(vp.w - card.w - m, x));
  const clampY = (y: number) => Math.max(m, Math.min(vp.h - card.h - m, y));
  if (side === "inside") {
    return { x: Math.round(clampX(box.x + box.w - card.w - 26)), y: Math.round(clampY(box.y + box.h - card.h - 26)), side, caret: 0 };
  }
  if (side === "right" || side === "left") {
    const x = clampX(side === "right" ? box.x + box.w + gap : box.x - gap - card.w);
    const y = clampY(cy - card.h / 2);
    return { x: Math.round(x), y: Math.round(y), side, caret: Math.round(Math.max(30, Math.min(card.h - 30, cy - y))) };
  }
  const y = clampY(side === "below" ? box.y + box.h + gap : box.y - gap - card.h);
  const x = clampX(cx - card.w / 2);
  return { x: Math.round(x), y: Math.round(y), side, caret: Math.round(Math.max(34, Math.min(card.w - 34, cx - x))) };
}

/** The card that says what the lit part is for. It measures itself, stands where `place` says and
 *  glides there when the part changes; its first position is taken without moving. */
export function TourCard({
  box,
  ready,
  prefer,
  labelledBy,
  className,
  children,
}: {
  box: Box | null;
  /** The part has been looked for (so "no box" really means "no part"). */
  ready: boolean;
  prefer?: Side | Side[];
  labelledBy: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const size = useSize(ref);
  const [vp, setVp] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const read = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const raf = requestAnimationFrame(read);
    window.addEventListener("resize", read);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", read);
    };
  }, []);
  const at = size && vp && ready ? place(box, size, vp, prefer) : null;
  // The first place is where it appears; after that it glides.
  const [glides, setGlides] = useState(false);
  const placed = at != null;
  useEffect(() => {
    if (!placed) return;
    const id = window.setTimeout(() => setGlides(true), 80);
    return () => window.clearTimeout(id);
  }, [placed]);
  useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      tabIndex={-1}
      data-side={at?.side}
      data-first={!glides || undefined}
      className={`tour__card ${className ?? ""}`}
      style={{ transform: at ? `translate3d(${at.x}px, ${at.y}px, 0)` : "translate3d(-200vw, 0, 0)", opacity: at ? 1 : 0, ["--caret" as string]: `${at?.caret ?? 0}px` }}
    >
      {children}
    </div>
  );
}

function useSize(ref: RefObject<HTMLDivElement | null>): { w: number; h: number } | null {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((was) => (was && was.w === el.offsetWidth && was.h === el.offsetHeight ? was : { w: el.offsetWidth, h: el.offsetHeight }));
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}
