"use client";

import { GraduationCap, Sun } from "lucide-react";
import { cn } from "@/lib/cn";

export type WallMode = "day" | "learn";

/** The "My Day | Learn" switch at the top of a child's wall screen — one tap (or a swipe) flips
 *  between their routines and Harbor Learn. A small badge on Learn says something's waiting. */
export function ModeSwitch({ mode, onChange, tone, badge }: { mode: WallMode; onChange: (m: WallMode) => void; tone: "dark" | "light"; badge?: number | "dot" | null }) {
  const light = tone === "light";
  const seg = (m: WallMode, icon: React.ReactNode, label: string) => {
    const on = mode === m;
    return (
      <button
        type="button"
        role="tab"
        aria-selected={on}
        onClick={() => !on && onChange(m)}
        className={cn(
          "kiosk-tap relative z-[1] flex h-12 items-center justify-center gap-2 rounded-full px-4 font-display text-[17px] font-bold transition-colors duration-500 sm:px-6",
          on ? "text-[#0c2233]" : light ? "text-[#edf3fa]/85" : "text-ktext/80",
        )}
      >
        {icon}
        {label}
        {m === "learn" && badge && !on && (
          <span className={cn("absolute flex items-center justify-center rounded-full bg-[#f6c453] font-display font-extrabold text-[#4a3200]", badge === "dot" ? "right-2.5 top-2.5 h-2.5 w-2.5" : "-right-1 -top-1 h-6 min-w-6 px-1.5 text-sm ring-2 ring-[#0c2233]")}>
            {badge === "dot" ? "" : badge}
          </span>
        )}
      </button>
    );
  };
  return (
    <div role="tablist" aria-label="My Day or Learn" className="relative grid grid-cols-2 items-center rounded-full bg-white/12 p-1 ring-1 ring-white/10">
      {/* sliding pill */}
      <span
        aria-hidden
        className="absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-full bg-[#f4f7fb] transition-transform duration-[520ms] ease-[var(--spring-soft)]"
        style={{ left: 4, transform: mode === "learn" ? "translateX(100%)" : "none" }}
      />
      {seg("day", <Sun className="h-5 w-5" strokeWidth={2.6} />, "My Day")}
      {seg("learn", <GraduationCap className="h-5 w-5" strokeWidth={2.6} />, "Learn")}
    </div>
  );
}
