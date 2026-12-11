"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import type { KioskChild } from "@/lib/kiosk/types";
import { clockLeft, secondsLeft, stopTimer, useClock, useKidTimers } from "@/lib/kiosk/kidTimer";
import { feedback, speak } from "@/lib/kiosk/feedback";
import { childColor } from "@/lib/kiosk/colors";
import { firstName } from "@/lib/members";
import { ChildAvatar } from "../ChildAvatar";
import { Ring } from "../fx/Ring";
import { DrawCheck } from "../fx/DrawCheck";

const GOLD = "#e8ae3e";
/** A timer nobody answered puts itself away. */
const FORGET_AFTER = 5 * 60_000;

/** The timers that are running, as small rings in the wall's rail — how much time is left, seen
 *  from anywhere. (As many as fit: the ones ending soonest come first.) */
export function RailTimers({ kids, onOpen }: { kids: KioskChild[]; onOpen: (kidId: string) => void }) {
  const timers = useKidTimers();
  const now = useClock([...timers.values()].some((t) => t.endAt != null), 500);
  const shown = kids
    .filter((k) => timers.has(k.id))
    .map((k) => ({ kid: k, t: timers.get(k.id)!, left: secondsLeft(timers.get(k.id)!, now) }))
    .sort((a, b) => a.left - b.left);
  if (shown.length === 0) return null;
  return (
    <>
      {shown.map(({ kid, t, left }) => (
        <button
          key={kid.id}
          type="button"
          onClick={() => (left <= 0 ? stopTimer(kid.id) : onOpen(kid.id))}
          aria-label={left <= 0 ? `${firstName(kid.name)}'s timer is done` : `${firstName(kid.name)}'s timer, ${clockLeft(left)} left`}
          className="tide-in kiosk-tap flex w-full flex-col items-center gap-1 rounded-[20px] py-1.5"
        >
          <Ring value={left <= 0 ? 1 : left / t.total} size={48} stroke={4.5} color={left <= 60 ? GOLD : childColor(kid)} track="var(--k-raise)">
            {left <= 0 ? <DrawCheck className="h-6 w-6 text-kbeacon" /> : <ChildAvatar child={kid} size={34} rounded="rounded-full" />}
          </Ring>
          <span className="font-display text-[14px] font-bold leading-none tabular-nums text-ktext">{left <= 0 ? "Done" : clockLeft(left)}</span>
        </button>
      ))}
    </>
  );
}

/** Rings the bell for every kid's timer, whatever the wall is showing: a nudge with a minute to
 *  go on the longer ones, then "Time's up!" with a card nobody can miss. `hide` is the kid whose
 *  own screen is open — that shows it itself. */
export function KidTimers({ kids, hide, onRing }: { kids: KioskChild[]; hide: string | null; /** One just ran out (the wall wakes up for it). */ onRing?: () => void }) {
  const timers = useKidTimers();
  const now = useClock([...timers.values()].some((t) => t.endAt != null), 500);

  const rung = useRef(new Map<string, number>());
  const ring = useRef(onRing);
  useEffect(() => {
    ring.current = onRing;
  });
  useEffect(() => {
    for (const [kid, t] of timers) {
      if (t.endAt == null) continue;
      const left = secondsLeft(t, now);
      const seen = rung.current.get(kid + t.endAt) ?? 0;
      if (left <= 0 && seen < 2) {
        rung.current.set(kid + t.endAt, 2);
        feedback("window-open");
        speak("Time's up!");
        ring.current?.();
      } else if (left > 0 && left <= 60 && t.total >= 180 && seen < 1) {
        rung.current.set(kid + t.endAt, 1);
        feedback("time-soon");
      }
      if (now - t.endAt > FORGET_AFTER) stopTimer(kid);
    }
  }, [timers, now]);

  const over = kids.filter((k) => k.id !== hide && timers.has(k.id) && secondsLeft(timers.get(k.id)!, now) <= 0);
  if (over.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-5 z-40 flex flex-col items-center gap-3 px-4">
      {over.map((k) => (
        <button
          key={k.id}
          type="button"
          onClick={() => stopTimer(k.id)}
          aria-label={`${firstName(k.name)}'s timer is done. Put it away`}
          className="drop-in kiosk-tap pointer-events-auto flex min-h-[76px] items-center gap-4 rounded-full bg-kpanel py-2 pl-2.5 pr-6 text-left text-ktext shadow-k-pop ring-1 ring-kline/60"
        >
          <Ring value={1} size={60} stroke={5} color={GOLD} track="var(--k-raise)">
            <ChildAvatar child={k} size={44} rounded="rounded-full" />
          </Ring>
          <span className="pr-2">
            <span className="block font-display text-[24px] font-extrabold leading-tight">Time&apos;s up!</span>
            <span className="block text-[16px] font-medium leading-tight text-kmute">{firstName(k.name)}&apos;s timer</span>
          </span>
          <X className="h-5 w-5 text-kmute" aria-hidden />
        </button>
      ))}
    </div>
  );
}
