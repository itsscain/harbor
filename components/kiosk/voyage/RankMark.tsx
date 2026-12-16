"use client";

import { Anchor, Award, Binoculars, Compass, Flag, Landmark, LifeBuoy, Lightbulb, Medal, Sailboat, Ship, ShipWheel, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { toNextWords, type RankKey, type Standing } from "@/lib/voyage";

/** Each rank's own mark (Harbor's interface draws with line icons; a rank is always named too). */
export const RANK_ICON: Record<RankKey, LucideIcon> = {
  deckhand: Anchor,
  sailor: Sailboat,
  lookout: Binoculars,
  navigator: Compass,
  bosun: LifeBuoy,
  mate: Ship,
  skipper: ShipWheel,
  captain: Medal,
  commodore: Flag,
  admiral: Award,
  harbormaster: Landmark,
  keeper: Lightbulb,
};

/**
 * A kid's rank on one line: its mark, its name, how far along the stretch they are, and what's
 * left ("77 to Bosun"). It takes the color of whatever it sits on (`--tone` / `--tone-ink`).
 *   words: full = name + what's left · name = just the name · none = mark and meter.
 */
export function RankLine({ stand, words = "full", className }: { stand: Standing; words?: "full" | "name" | "none"; className?: string }) {
  const Icon = RANK_ICON[stand.rank.key];
  return (
    <span className={cn("rank-line", className)} role="img" aria-label={`${stand.rank.name}. ${toNextWords(stand)}.`}>
      <Icon className="rank-line__mark" strokeWidth={2.3} aria-hidden />
      {words !== "none" && (
        <span className="rank-line__name" aria-hidden>
          {stand.rank.name}
        </span>
      )}
      <span className="rank-line__bar" aria-hidden>
        <span className="fill-tide" style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, stand.share))})` }} />
      </span>
      {words === "full" && (
        <span className="rank-line__left" aria-hidden>
          {stand.left} to {stand.next ? stand.next.name : "next light"}
        </span>
      )}
    </span>
  );
}

/** A rank as a small mark with its name beside it (a card's header, a list). */
export function RankChip({ stand, className }: { stand: Standing; className?: string }) {
  const Icon = RANK_ICON[stand.rank.key];
  return (
    <span className={cn("rank-chip", className)} role="img" aria-label={`${stand.rank.name}. ${toNextWords(stand)}.`}>
      <Icon className="h-[15px] w-[15px] shrink-0" strokeWidth={2.4} aria-hidden />
      <span className="truncate" aria-hidden>
        {stand.rank.name}
      </span>
    </span>
  );
}
