"use client";

import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { HAPTIC, haptic } from "@/lib/kiosk/feedback";
import { cn } from "@/lib/cn";

/** How long a hold takes. Long enough to be meant, short enough not to be a chore. */
export const HOLD_MS = 900;

type Phase = "idle" | "filling" | "done" | "short";

/** Press and HOLD: water rises in the button while the finger stays down, and only a full
 *  button counts. For the things that should be meant (a step ticked in a rush, a grandparent's
 *  record), so quick fingers and little hands can't do them by accident.
 *  A quick tap isn't wrong: the water laps up and falls back, the button sways, and the caption
 *  says what to do. Works with Enter or Space held down too. */
export function useHold(onHold: () => void, { ms = HOLD_MS, disabled = false }: { ms?: number; disabled?: boolean } = {}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const timer = useRef(0);
  const settle = useRef(0);
  const pressed = useRef(false); // a finger or a key went down (so the click that follows isn't the whole story)
  const live = useRef(onHold);
  useEffect(() => {
    live.current = onHold;
  }, [onHold]);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(settle.current);
    },
    [],
  );

  const start = useCallback(() => {
    if (disabled) return;
    window.clearTimeout(settle.current);
    window.clearTimeout(timer.current);
    setPhase("filling");
    haptic(HAPTIC.tapLight, true);
    timer.current = window.setTimeout(() => {
      setPhase("done");
      live.current();
      // (Whatever it finished usually takes the button away; if it stays, it's ready again.)
      settle.current = window.setTimeout(() => setPhase("idle"), 900);
    }, ms);
  }, [disabled, ms]);
  const stop = useCallback(() => {
    setPhase((p) => {
      if (p !== "filling") return p;
      window.clearTimeout(timer.current);
      settle.current = window.setTimeout(() => setPhase((q) => (q === "short" ? "idle" : q)), 720);
      return "short";
    });
  }, []);

  const bind = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button > 0) return;
      pressed.current = true;
      start();
    },
    // A click with no press before it comes from a screen reader or a switch (they can't hold):
    // activating the button that way is already deliberate, so it counts.
    onClick: () => {
      if (pressed.current) {
        pressed.current = false;
        return;
      }
      if (disabled) return;
      setPhase("done");
      live.current();
      settle.current = window.setTimeout(() => setPhase("idle"), 900);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onKeyDown: (e: React.KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
        e.preventDefault();
        pressed.current = true;
        start();
      }
    },
    onKeyUp: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") stop();
    },
    onBlur: stop,
  };
  return { phase, bind, ms };
}

export function HoldButton({
  onHold,
  children,
  caption = "Press and hold",
  ms,
  water,
  row = false,
  className,
  style,
  disabled,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  onHold: () => void;
  children: ReactNode;
  /** The small line that says what to do (null: none). */
  caption?: string | null;
  ms?: number;
  /** Laid out as a row of a list (its caption sits at the end) instead of a button. */
  row?: boolean;
  /** The water's color (default: a light veil, right for a solid-colored button). */
  water?: string;
}) {
  const { phase, bind, ms: took } = useHold(onHold, { ms, disabled });
  return (
    <button
      type="button"
      disabled={disabled}
      data-hold={phase}
      data-no-press
      className={cn("hold kiosk-tap", row ? "hold--row" : "hold--stack", phase === "short" && "pin-sway", className)}
      style={{ "--hold-ms": `${took}ms`, ...(water ? { "--hold-water": water } : null), ...style } as CSSProperties}
      {...bind}
      {...rest}
    >
      <span aria-hidden className="hold__water" />
      <span className="hold__label">{children}</span>
      {caption && <span className="hold__caption font-sans">{caption}</span>}
    </button>
  );
}
