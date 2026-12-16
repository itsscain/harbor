"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { stageScale } from "./kit";

// The stage a lesson's activity and an Arcade game's board sit on: it shows them as large as the
// wall allows (they're laid out for a small screen), and brings down one that's a little too tall.

/** Never more than this much larger: it should feel made for the wall, not blown up. */
const FIT_MOST = 1.34;
/** …and never less than this: a little too tall for a short wall shrinks to fit, anything more
 *  keeps its size and scrolls from its top. */
const FIT_LEAST = 0.86;
/** Room kept clear at each side when a stage grows (the companion's corner). */
const FIT_GUTTER = 128;
/** The corner the companion stands in (px from the left and from the bottom). */
const COMPANION_BOX = 138;
/** Is this something you can see (a card, a button, a picture, a panel), not just a wrapper that
 *  lays things out? Asked of the element itself, so a new kind of panel needs no list to join. */
function isPainted(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.tagName === "BUTTON" || el.tagName === "IMG" || el.tagName === "CANVAS") return true;
  const cs = getComputedStyle(el);
  return (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") || cs.backgroundImage !== "none" || cs.borderTopWidth !== "0px";
}
/** The visible parts of the stage (the first few hundred: a lesson has far fewer). */
function paintedParts(root: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const all = root.getElementsByTagName("*");
  for (let i = 0; i < all.length && i < 700; i++) {
    const el = all[i];
    if (isPainted(el)) out.push(el);
  }
  return out;
}

/** Where a part sits in the stage BY LAYOUT, in unscaled px: an entrance animation (a card that
 *  pops in starts at 0.72) and the stage's own scale must not count, or the stage measures a card
 *  mid-flight and grows it off the edges of the screen. */
function layoutSpan(el: HTMLElement, root: HTMLElement): [number, number] | null {
  let x = 0;
  let at: HTMLElement | null = el;
  while (at && at !== root) {
    x += at.offsetLeft;
    at = at.offsetParent as HTMLElement | null;
  }
  return at === root && el.offsetWidth > 1 && el.offsetHeight > 1 ? [x, x + el.offsetWidth] : null;
}

/**
 * The stage an activity sits on. An activity laid out for a small screen would float in the
 * middle of a kitchen wall with empty sea all round it, so (for FIT_KINDS) the stage measures
 * what the activity really paints and shows it as large as fits, up to FIT_MOST. One that's a
 * little too tall for a short wall comes down to fit (never under FIT_LEAST) instead of scrolling.
 */
export function FitStage({ on, still, fill, dim, steady, gutter = FIT_GUTTER, least = FIT_LEAST, onCrowd, children }: { on: boolean; /** Take the new size at once (Movement: still). */ still: boolean; /** A workspace: give it the whole height. */ fill?: boolean; dim?: boolean; /** A game's board: its size is settled once, and after that it only comes down (a round must not grow or jump under a finger). */ steady?: boolean; /** Room kept clear at each side. */ gutter?: number; /** The smallest it may be shown. */ least?: number; /** Told when what's on the stage reaches the companion's corner (and when it leaves). */ onCrowd?: (crowded: boolean) => void; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  const settled = useRef(false);
  const crowd = useRef(onCrowd);
  useEffect(() => {
    crowd.current = onCrowd;
  });
  /** Does anything the activity paints sit over the companion's corner (bottom-left)? */
  const lookAtCorner = () => {
    const n = inner.current;
    if (!n || !crowd.current) return;
    const edge = COMPANION_BOX;
    const top = window.innerHeight - edge;
    crowd.current(
      paintedParts(n).some((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 2 && r.height > 2 && r.left < edge && r.right > 0 && r.bottom > top;
      }),
    );
  };
  useLayoutEffect(() => {
    const o = outer.current;
    const n = inner.current;
    if (!o || !n) return;
    let wait = 0;
    const fit = () => {
      if (on) {
        let left = Infinity;
        let right = -Infinity;
        for (const el of paintedParts(n)) {
          const span = layoutSpan(el, n);
          if (!span) continue;
          left = Math.min(left, span[0]);
          right = Math.max(right, span[1]);
        }
        const w = right > left ? right - left : n.offsetWidth;
        const h = n.offsetHeight;
        if (w && h) {
          // Growing stops short of the corners: the companion sits bottom-left, and a row of answers
          // shouldn't run under it (or to the very edge of the glass).
          const grow = Math.max(1, Math.min(FIT_MOST, (o.clientWidth - 2 * gutter) / w, (o.clientHeight * 0.95) / h));
          const squeeze = o.clientHeight / h;
          const next = squeeze >= 1 ? grow : squeeze >= least ? squeeze : 1;
          // (A hair of a change isn't worth moving for, unless it's what keeps it on the screen.)
          const to = next < 1 ? Math.floor(next * 100) / 100 : Math.round(next * 100) / 100;
          const first = !settled.current;
          settled.current = true;
          setK((cur) => (steady && !first ? Math.min(cur, to) : next >= 1 && cur >= 1 && Math.abs(cur - next) < 0.025 ? cur : to));
        }
      }
      lookAtCorner();
    };
    // (Gathered up: a row of tiles popping in ends a dozen animations at once.)
    const later = () => {
      window.clearTimeout(wait);
      wait = window.setTimeout(fit, 90);
    };
    fit();
    const ro = new ResizeObserver(later);
    ro.observe(o);
    ro.observe(n);
    // A part that arrives or grows without changing the stage's height (two trays become one).
    n.addEventListener("animationend", later);
    n.addEventListener("transitionend", later);
    return () => {
      window.clearTimeout(wait);
      ro.disconnect();
      n.removeEventListener("animationend", later);
      n.removeEventListener("transitionend", later);
    };
  }, [on, steady, gutter, least]);
  const shown = on ? k : 1;
  useEffect(() => {
    stageScale.value = shown;
    // A new size moves what's painted without resizing anything: look at the corner again.
    const t = window.setTimeout(lookAtCorner, 60);
    return () => {
      window.clearTimeout(t);
      stageScale.value = 1;
    };
  }, [shown]);
  return (
    <div ref={outer} className="flex min-h-0 w-full flex-1 justify-center">
      {/* my-auto (not align-items) centers it, so a tall activity overflows downward and scrolls instead of losing its top */}
      <div ref={inner} className={cn("l-stage relative flex w-full justify-center", fill ? "h-full min-h-[500px]" : "my-auto", dim && "l-stage--held")} style={shown !== 1 ? { transform: `scale(${shown})`, transformOrigin: shown < 1 ? "50% 0" : undefined, transition: still ? "none" : undefined } : undefined}>
        {children}
      </div>
    </div>
  );
}
