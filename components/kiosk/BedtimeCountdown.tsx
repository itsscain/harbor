"use client";

import { useEffect, useState } from "react";
import { BedDouble, Moon, Sun, Sunset, type LucideIcon } from "lucide-react";
import { minutesIntoDayInTz } from "@/lib/tz";
import { cn } from "@/lib/cn";

/** The wind-down we draw: the last four hours before bed. */
const WINDOW = 240;

function bedtimeOf(bedtime: string, nowMin: number) {
  const m = /^(\d{1,2}):(\d{2})/.exec(bedtime.trim());
  if (!m) return null;
  const diff = Number(m[1]) * 60 + Number(m[2]) - nowMin; // minutes until bed; negative once it's past
  const asleep = diff <= -120; // the small hours are "asleep", not a stale "Bedtime!" all night
  const past = diff <= 0;
  const at = past ? 1 : Math.max(0, Math.min(1, 1 - diff / WINDOW)); // 0 = far off, 1 = bed
  const Icon: LucideIcon = past || at > 0.82 ? Moon : at > 0.45 ? Sunset : Sun;
  const hours = Math.round(diff / 60);
  const label = asleep ? "Sleep time" : past ? "Bedtime!" : diff < 15 ? "Almost bedtime" : diff < 60 ? `${diff} min till bed` : diff <= WINDOW ? `${hours} hr${hours === 1 ? "" : "s"} till bed` : "Lots of time till bed";
  const short = asleep ? "Sleep" : past ? "Bedtime!" : diff < 60 ? `${diff} min` : `${hours} hr`;
  return { Icon, label, short, at };
}

/** How long until bed, for someone who can't read a clock: the evening as a strip that goes from
 *  daylight to dark, with the sun sliding along it toward the bed. */
export function BedtimeCountdown({
  bedtime,
  tz,
  variant = "chip",
  onSpeak,
  className,
}: {
  bedtime: string;
  /** The family's time zone. */
  tz?: string;
  variant?: "chip" | "full";
  onSpeak?: (text: string) => void;
  className?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const local = new Date(now);
  const p = bedtimeOf(bedtime, tz ? minutesIntoDayInTz(now, tz) : local.getHours() * 60 + local.getMinutes());
  if (!p) return null;
  const { Icon } = p;

  if (variant === "chip") {
    return (
      <div className={cn("flex items-center gap-2 text-kmute", className)}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-kraise" role="img" aria-label={p.label}>
          <span className="fill-tide absolute inset-0 origin-left rounded-full bg-kwater" style={{ transform: `scaleX(${1 - p.at})` }} />
        </span>
        <span className="whitespace-nowrap text-[14px] font-semibold tabular-nums">{p.short}</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSpeak ? () => onSpeak(p.label) : undefined}
      className={cn("kiosk-tap flex w-full items-center gap-3 rounded-[20px] bg-kraise/70 px-3.5 py-3 text-left", className)}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold leading-tight text-ktext">{p.label}</span>
        <span className="relative mb-2 mt-4 block h-2.5 rounded-full" style={{ background: "linear-gradient(90deg, #ffd58a, #e79a72 34%, #6d5b9a 66%, #223058)" }} role="img" aria-label={p.label}>
          <span
            className="absolute left-0 top-1/2 flex h-7 w-full"
            style={{ transform: `translate(calc(${p.at} * (100% - 28px)), -50%)`, transition: "transform 1.6s var(--ease-tide)" }}
            aria-hidden
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#24385a] shadow-[0_3px_10px_rgba(0,0,0,0.35)]">
              <Icon className="h-4 w-4" strokeWidth={2.4} />
            </span>
          </span>
        </span>
      </span>
      <BedDouble className="h-6 w-6 shrink-0 text-kmute" aria-hidden />
    </button>
  );
}
