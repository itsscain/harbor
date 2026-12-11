"use client";

import { CloudOff } from "lucide-react";
import type { Member } from "@/lib/members";
import { formatInTz } from "@/lib/tz";
import { EveryoneChip, MemberChip } from "../Member";
import { Rolling } from "../fx/Rolling";
import { WeatherChip } from "../WeatherWidget";
import { cn } from "@/lib/cn";

/** The wall's top bar: the time and date (family time zone), the weather, and the whole
 *  family as filter chips — pick a person and Today/Calendar/Chores show just them. */
export function WallTopBar({
  now,
  tz,
  weather,
  members,
  filter,
  onFilter,
  showFilter,
  greeting,
  online,
  syncStatus,
}: {
  now: number;
  tz: string;
  weather?: { lat?: number; lon?: number; label?: string } | null;
  members: Member[];
  filter: string | null;
  onFilter: (id: string | null) => void;
  showFilter: boolean;
  greeting?: string | null;
  online: boolean;
  syncStatus: string;
}) {
  const time = formatInTz(now, tz, { hour: "numeric", minute: "2-digit" });
  const [clock, ampm] = time.split(/\s+/);
  const date = formatInTz(now, tz, { weekday: "long", month: "long", day: "numeric" });
  const compact = members.length > 5;

  return (
    <header className="relative z-[1] flex h-[82px] shrink-0 items-center gap-5 pl-5 pr-5 pt-1">
      <div className="shrink-0">
        <p className="font-display text-[38px] font-bold leading-none tracking-tight text-ktext tabular-nums">
          <Rolling value={Number(clock.split(":")[0])} />
          <span className="relative -top-[0.04em]">:</span>
          <Rolling value={Number(clock.split(":")[1])} pad={2} />
          {ampm && <span className="ml-1 text-[17px] font-semibold text-kmute">{ampm}</span>}
        </p>
        <p className="mt-1 text-[15px] font-semibold leading-none text-kmute">{date}</p>
      </div>

      {weather?.lat != null && weather?.lon != null && (
        <div className="shrink-0 border-l border-kline/80 pl-5">
          <WeatherChip lat={weather.lat} lon={weather.lon} label={weather.label} />
        </div>
      )}

      <div className="min-w-0 flex-1" />

      {showFilter && members.length > 1 ? (
        <div key="show" className="no-scrollbar tide-fade -my-2 flex min-w-0 items-center gap-2 overflow-x-auto py-2" role="group" aria-label="Show">
          <EveryoneChip selected={filter === null} compact={compact} onClick={() => onFilter(null)} />
          {members.map((m) => (
            <MemberChip
              key={m.id}
              member={m}
              compact={compact}
              selected={filter === m.id}
              onClick={() => onFilter(filter === m.id ? null : m.id)}
            />
          ))}
        </div>
      ) : greeting ? (
        <p key="hello" className="tide-fade truncate font-display text-xl font-bold text-ktext">{greeting}</p>
      ) : null}

      <SyncDot online={online} status={syncStatus} />
    </header>
  );
}

/** Quiet sync health: nothing loud when all is well. */
function SyncDot({ online, status }: { online: boolean; status: string }) {
  if (!online) {
    return (
      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-kraise px-3 py-1.5 text-sm font-semibold text-kmute" title="Offline — the wall keeps working">
        <CloudOff className="h-4 w-4" /> Offline
      </span>
    );
  }
  const syncing = status === "syncing";
  const hiccup = status === "error";
  // Quiet on purpose: a wall syncs every half minute, and something spinning in the corner of
  // an ADHD eye is the last thing anyone needs. The dot just breathes while it's busy.
  return (
    <span
      className="flex h-8 w-4 shrink-0 items-center justify-center"
      title={syncing ? "Syncing…" : hiccup ? "Sync hiccup — will retry" : "Up to date"}
      aria-label={syncing ? "Syncing" : hiccup ? "Sync will retry" : "Up to date"}
    >
      <span className={cn("h-2 w-2 rounded-full transition-colors duration-1000", hiccup ? "bg-amber-400" : syncing ? "bg-kwater/60" : "bg-emerald-500/70")} />
    </span>
  );
}
