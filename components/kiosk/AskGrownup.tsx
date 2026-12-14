"use client";

import { useState, type CSSProperties } from "react";
import { ChevronLeft, Clock3, HandHeart, Smartphone } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import { KSheet } from "./ui";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { DrawCheck } from "./fx/DrawCheck";
import { isSystemRequest, REQUEST_KINDS, type RequestKind } from "@/lib/command";
import { feedback } from "@/lib/kiosk/feedback";
import { tzOf } from "@/lib/kiosk/time";
import { formatTimeInTz } from "@/lib/tz";
import { cn } from "@/lib/cn";
import { useNow } from "./wall/useNow";

type Kiosk = ReturnType<typeof useKiosk>;
const SCREEN_MINUTES = [15, 30, 60];
/** An ask that hasn't been answered counts as "still waiting" for this long; after that they
 *  can ask again. "I need you" comes back much sooner. */
const WAIT_MIN: Record<string, number> = { help: 10 };
const WAIT_DEFAULT_MIN = 120;
/** One of each kind at a time, and this many at once: a grown-up's phone isn't a doorbell. */
const MAX_WAITING = 3;

/** "Ask" — a kid's way to ask for something without shouting across the house. It goes to the
 *  grown-ups' phones; the wall shows their answer (WallCommandLayer). */
export function AskGrownup({ kiosk, childId, childName, haptics = true, sound = true }: { kiosk: Kiosk; childId: string; childName: string; haptics?: boolean; sound?: boolean }) {
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(false);
  const [sent, setSent] = useState(false);
  const fx = { sound, haptics };
  const now = useNow();
  const state = kiosk.state;
  // What they've already asked for and not had an answer to: on the server, or still on its way.
  const waiting = new Map<string, number>();
  const note = (kind: string, iso: string) => {
    const at = Date.parse(iso);
    if (now - at < (WAIT_MIN[kind] ?? WAIT_DEFAULT_MIN) * 60_000 && at > (waiting.get(kind) ?? 0)) waiting.set(kind, at);
  };
  // (Only what THEY asked: a notice the wall sent by itself doesn't use up one of their asks.)
  for (const r of state?.snapshot.requests ?? []) if (r.child_id === childId && r.status === "pending" && !isSystemRequest(r.kind)) note(r.kind, r.created_at);
  for (const o of state?.outbox ?? []) if (o.kind === "request" && o.child_id === childId && !isSystemRequest(o.request_kind)) note(o.request_kind, o.created_at);
  const full = waiting.size >= MAX_WAITING;
  const tz = tzOf(state ?? null);

  const close = () => {
    setOpen(false);
    setMinutes(false);
    setSent(false);
  };
  const send = (kind: RequestKind, amount?: number) => {
    if (full || waiting.has(kind)) return;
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
                  : REQUEST_KINDS.map((k, i) => {
                      const asked = waiting.get(k.kind);
                      const rest = asked != null || full;
                      return (
                        <button
                          key={k.kind}
                          type="button"
                          disabled={rest}
                          onClick={() => {
                            if (k.kind !== "screen_time") return send(k.kind);
                            feedback("tap", fx);
                            setMinutes(true);
                          }}
                          className={cn(tile, "tide-in transition-opacity duration-500", rest && "opacity-55")}
                          style={{ "--i": i } as CSSProperties}
                        >
                          <StepPic e={k.emoji} className="h-10 w-10 text-[30px]" />
                          <span className="min-w-0">
                            <span className="block">{k.label}</span>
                            {asked != null && (
                              <span className="mt-1 flex items-center gap-1 whitespace-nowrap text-[14px] font-semibold leading-none text-kmute">
                                <Clock3 className="h-3.5 w-3.5 shrink-0" /> Asked {formatTimeInTz(asked, tz)}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
              </div>
              <p className="mt-5 flex items-center justify-center gap-2 text-balance text-center text-[15px] font-medium text-kmute">
                <Smartphone className="h-4 w-4 shrink-0" />
                {full ? "You've asked for three things. A grown-up will answer soon." : waiting.size > 0 ? "A grown-up has what you asked. They'll answer soon." : "A grown-up gets this on their phone"}
              </p>
            </div>
          )}
        </KSheet>
      )}
    </>
  );
}
