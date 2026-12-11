"use client";

import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import { cn } from "@/lib/cn";
import { Pressable } from "./Pressable";

/** Reusable numeric PIN pad. Calls onComplete when `length` digits are entered. */
export function PinPad({
  onComplete,
  length = 4,
  shake = false,
}: {
  onComplete: (pin: string) => void;
  length?: number;
  shake?: boolean;
}) {
  const [pin, setPin] = useState("");
  const typed = useRef("");

  function set(next: string) {
    typed.current = next;
    setPin(next);
  }
  function press(d: string) {
    if (typed.current.length >= length) return;
    const next = typed.current + d;
    set(next);
    if (next.length === length) {
      onComplete(next);
      window.setTimeout(() => set(""), 320);
    }
  }
  // A keyboard works too (a desktop, or a keyboard case on the wall's tablet).
  const keys = useRef(press);
  useEffect(() => {
    keys.current = press;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) keys.current(e.key);
      else if (e.key === "Backspace") set(typed.current.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const key = "flex h-[68px] w-[68px] items-center justify-center rounded-full font-display text-[27px] font-bold text-ktext transition-colors duration-200";
  return (
    <div className="flex flex-col items-center">
      <div className={cn("mb-7 flex justify-center gap-4", shake && "pin-sway")} aria-label={`${pin.length} of ${length} digits`}>
        {Array.from({ length }).map((_, i) => (
          <span key={i} className="relative h-[15px] w-[15px] rounded-full bg-ktext/12">
            <span
              className="absolute inset-0 rounded-full bg-kwater transition-transform duration-300 ease-[var(--spring-pop)]"
              style={{ transform: i < pin.length ? "scale(1.12)" : "scale(0)" }}
            />
          </span>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-x-5 gap-y-3">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <Pressable key={n} haptics onClick={() => press(String(n))} className={cn(key, "bg-kraise active:bg-kwater active:text-konwater")}>
            {n}
          </Pressable>
        ))}
        <span />
        <Pressable haptics onClick={() => press("0")} className={cn(key, "bg-kraise active:bg-kwater active:text-konwater")}>
          0
        </Pressable>
        <Pressable haptics onClick={() => set(typed.current.slice(0, -1))} className={cn(key, "text-kmute")} aria-label="Delete">
          <Delete className="h-7 w-7" />
        </Pressable>
      </div>
    </div>
  );
}
