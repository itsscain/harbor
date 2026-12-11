"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { X } from "lucide-react";
import { wantsStillness } from "../fx/transition";

const Leave = createContext<() => void>(() => {});
/** Inside a KidScreen: close it the same gentle way its own Close button does. */
export const useLeave = () => useContext(Leave);

/** A full page that rises over a kid's day (the timer, the store): their color washing in from
 *  the corners, a title, and one way out. It sinks back the way it came. */
export function KidScreen({ title, tone, right, onClose, children }: { title: string; tone: string; right?: ReactNode; onClose: () => void; children: ReactNode }) {
  const [out, setOut] = useState(false);
  const done = useRef(onClose);
  useEffect(() => {
    done.current = onClose;
  });
  const leave = useCallback(() => {
    if (wantsStillness()) return done.current();
    setOut(true);
    window.setTimeout(() => done.current(), 320);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && leave();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);
  return (
    <div
      className="kid-screen"
      data-wall="night"
      data-out={out || undefined}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ "--tone": tone } as CSSProperties}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <header className="kid-screen__top">
        <h2 className="min-w-0 truncate font-display text-[30px] font-extrabold tracking-tight text-ktext">{title}</h2>
        <div className="flex shrink-0 items-center gap-3">
          {right}
          <button type="button" onClick={leave} aria-label="Close" className="kid-pill kiosk-tap !min-h-14 !w-14 justify-center !px-0">
            <X className="h-6 w-6" />
          </button>
        </div>
      </header>
      <div className="kid-screen__body">
        <Leave.Provider value={leave}>{children}</Leave.Provider>
      </div>
    </div>
  );
}
