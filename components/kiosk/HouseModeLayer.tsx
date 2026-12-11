"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { BookOpen, House, Moon, MonitorOff, VolumeX, type LucideIcon } from "lucide-react";
import { readHouseMode, effectiveHouseMode, houseModeMeta, type HouseMode } from "@/lib/command";

/** Each house mode's icon (the rail's badge and a kid's pill use it too). */
export const HOUSE_MODE_ICON: Record<HouseMode, LucideIcon> = { normal: House, homework: BookOpen, quiet: VolumeX, bedtime: Moon, screen_free: MonitorOff };

/**
 * Parent Power — House Modes on the wall. Reads households.settings.house_mode (rides
 * the snapshot, nudged in <1s when the parent flips it) and paints the wall accordingly:
 * a calm top ribbon for every mode, a gentle full tint for wind-down modes, and a soft
 * "screens are resting" cover for screen-free. The cover is humane — a tap peeks past it
 * for a moment (kids can always see the clock) rather than hard-locking the tablet.
 */
export function HouseModeLayer({
  settings,
  childId,
  ribbon = true,
}: {
  settings: Record<string, unknown> | null | undefined;
  childId?: string | null;
  /** The line along the top that names the mode. The wall says it in its rail and on a kid's
   *  own screen instead (where the top row is taken), so it passes false. */
  ribbon?: boolean;
}) {
  const state = effectiveHouseMode(readHouseMode(settings), childId);
  const meta = houseModeMeta(state.mode);
  const [peekUntil, setPeekUntil] = useState(0);
  const [, force] = useState(0);

  // Re-check the peek window + mode expiry roughly each second.
  useEffect(() => {
    const id = window.setInterval(() => force((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (state.mode === "normal") return null;
  const peeking = Date.now() < peekUntil;
  const Icon = HOUSE_MODE_ICON[state.mode];

  return (
    <>
      {/* Calm top ribbon — an ambient status, never blocking. */}
      {ribbon && (
        <div className="pointer-events-none fixed inset-x-0 top-2.5 z-[24] flex justify-center px-4">
          <div key={state.mode} className="mode-ribbon" style={{ "--tone": meta.tint } as CSSProperties}>
            <Icon className="h-[18px] w-[18px]" strokeWidth={2.4} />
            <span>{meta.wallLine}</span>
          </div>
        </div>
      )}

      {/* Gentle whole-wall tint for wind-down modes (bedtime/quiet). */}
      {(state.mode === "bedtime" || state.mode === "quiet") && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[23] transition-opacity duration-1000"
          style={{ background: `radial-gradient(1200px 900px at 50% 120%, ${meta.tint}22, transparent 70%)` }}
        />
      )}

      {/* Screen-free — a soft cover. Tap to peek (kids keep the clock); it returns after. */}
      {state.mode === "screen_free" && !peeking && (
        // (Always the night look: it's a dark cover, whatever the wall is wearing.)
        <button
          data-wall="night"
          onClick={() => setPeekUntil(Date.now() + 18_000)}
          className="tide-fade fixed inset-0 z-[45] flex flex-col items-center justify-center gap-5 px-8 text-center"
          style={{ background: "radial-gradient(1200px 900px at 50% 40%, #14202f 0%, #0a0f16 70%)" }}
          aria-label="Screens are resting — tap to peek"
        >
          <span className="grid h-28 w-28 place-items-center rounded-full bg-white/[0.07] text-white/80 ring-1 ring-white/10">
            <MonitorOff className="h-12 w-12" strokeWidth={1.7} />
          </span>
          <h2 className="font-display text-[40px] font-extrabold leading-tight tracking-tight text-white">Screens are resting</h2>
          <p className="max-w-md text-balance text-[20px] leading-snug text-white/65">A grown-up turned on screen-free time. Go do something great — tap if you need to check the time.</p>
        </button>
      )}
    </>
  );
}
