"use client";

import { useState, type CSSProperties } from "react";
import { ChevronLeft, HandHeart, Smartphone } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import { KSheet } from "./ui";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { DrawCheck } from "./fx/DrawCheck";
import { REQUEST_KINDS, type RequestKind } from "@/lib/command";
import { feedback } from "@/lib/kiosk/feedback";

type Kiosk = ReturnType<typeof useKiosk>;
const SCREEN_MINUTES = [15, 30, 60];

/** "Ask" — a kid's way to ask for something without shouting across the house. It goes to the
 *  grown-ups' phones; the wall shows their answer (WallCommandLayer). */
export function AskGrownup({ kiosk, childId, childName, haptics = true, sound = true }: { kiosk: Kiosk; childId: string; childName: string; haptics?: boolean; sound?: boolean }) {
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(false);
  const [sent, setSent] = useState(false);
  const fx = { sound, haptics };

  const close = () => {
    setOpen(false);
    setMinutes(false);
    setSent(false);
  };
  const send = (kind: RequestKind, amount?: number) => {
    kiosk.requestSomething(childId, kind, { amount: amount ?? null });
    feedback("select", fx);
    setSent(true);
    window.setTimeout(close, 2400);
  };
  const tile = "kiosk-tap flex min-h-[76px] items-center gap-3.5 rounded-[20px] bg-kraise px-4 text-left text-[17px] font-bold leading-tight text-ktext";

  return (
    <>
      <Pressable haptics={haptics} sound={sound} fx="navigate-in" onClick={() => setOpen(true)} className="kid-pill">
        <HandHeart className="h-5 w-5" /> Ask
      </Pressable>

      {open && (
        <KSheet
          onClose={close}
          size="lg"
          title={
            sent ? null : (
              <div className="flex items-center gap-2">
                {minutes && (
                  <button type="button" onClick={() => setMinutes(false)} aria-label="Back" className="kiosk-tap -ml-2 flex h-11 w-11 items-center justify-center rounded-full text-kmute">
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                )}
                <div>
                  <p className="text-[15px] font-semibold text-kmute">{childName}</p>
                  <h2 className="font-display text-[26px] font-bold leading-tight">{minutes ? "How much time?" : "Ask a grown-up"}</h2>
                </div>
              </div>
            )
          }
        >
          {sent ? (
            <div className="tide-in flex flex-col items-center px-8 py-12 text-center">
              <span className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-500/15 text-kgood">
                <DrawCheck className="h-12 w-12" />
              </span>
              <h2 className="mt-5 font-display text-[28px] font-bold">Sent!</h2>
              <p className="mt-1.5 text-[17px] text-kmute">A grown-up will see it and answer you soon.</p>
            </div>
          ) : (
            <div className="px-5 pb-6 pt-1">
              <div key={String(minutes)} className={minutes ? "grid grid-cols-3 gap-3" : "grid grid-cols-2 gap-3 sm:grid-cols-3"}>
                {minutes
                  ? SCREEN_MINUTES.map((m, i) => (
                      <button key={m} type="button" onClick={() => send("screen_time", m)} className="kiosk-tap tide-in flex flex-col items-center rounded-[20px] bg-kraise py-7" style={{ "--i": i } as CSSProperties}>
                        <span className="font-display text-[40px] font-extrabold leading-none text-kwater">{m}</span>
                        <span className="mt-1.5 text-[15px] font-semibold text-kmute">minutes</span>
                      </button>
                    ))
                  : REQUEST_KINDS.map((k, i) => (
                      <button
                        key={k.kind}
                        type="button"
                        onClick={() => {
                          if (k.kind !== "screen_time") return send(k.kind);
                          feedback("tap", fx);
                          setMinutes(true);
                        }}
                        className={`${tile} tide-in`}
                        style={{ "--i": i } as CSSProperties}
                      >
                        <StepPic e={k.emoji} className="h-10 w-10 text-[30px]" />
                        <span>{k.label}</span>
                      </button>
                    ))}
              </div>
              <p className="mt-5 flex items-center justify-center gap-2 text-[15px] font-medium text-kmute">
                <Smartphone className="h-4 w-4" /> A grown-up gets this on their phone
              </p>
            </div>
          )}
        </KSheet>
      )}
    </>
  );
}
