"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { SHELLS } from "@/lib/learn/meta";
import { rng } from "@/lib/learn/gen";
import { pickSticker, RARITY_COLOR, type Sticker } from "@/lib/learn/stickers";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx, buzz } from "@/lib/learn/sfx";
import { Confetti } from "../Confetti";
import { Chunk, ShellIcon } from "./kit";
import { CHEST, Chest } from "./LessonDone";
import { Glyph, GlyphRow } from "./art/Glyph";

// Once a day, a treasure chest: a handful of shells, and sometimes a sticker. A small, reliable
// reason to come back tomorrow (and the streak does the rest).

export type ChestPrize = { shells: number; sticker: Sticker | null; shiny: boolean };

export function dailyPrize(childId: string, day: string, owned: Record<string, number>): ChestPrize {
  const r = rng(`daily:${childId}:${day}`);
  const [lo, hi] = SHELLS.dailyChest;
  const shells = lo + Math.floor(r() * (hi - lo + 1));
  const withSticker = r() < 0.35;
  const pick = withSticker ? pickSticker(`daily:${childId}:${day}`, owned, "wood") : null;
  return { shells, sticker: pick?.sticker ?? null, shiny: pick?.shiny ?? false };
}

export function DailyChest({ ready, prize, accent, reduced, onOpen, onClose }: { ready: boolean; prize: ChestPrize; accent: string; reduced: boolean; onOpen: () => void; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const tap = () => {
    if (open || !ready) return;
    setOpen(true);
    sfx("chest");
    buzz([0, 30, 40, 60]);
    window.setTimeout(() => {
      sfx("coin");
      void say(prize.sticker ? SAY.newSticker : SAY.shellsEarned);
    }, 650);
    onOpen();
  };
  return (
    <div className="l-dialog" onClick={open || !ready ? onClose : undefined}>
      <div className="relative">{open && !reduced && <Confetti count={36} spread={400} accent={accent} />}</div>
      <div className="l-pop-in l-panel l-dialog__card flex flex-col items-center gap-4" style={{ "--tone": "var(--l-gold)" } as React.CSSProperties} role="dialog" aria-label="Daily chest" onClick={(e) => e.stopPropagation()}>
        <p className="l-kicker">{open ? "Today's treasure" : ready ? "Daily chest" : "Daily chest"}</p>
        <p className="-mt-2 font-display text-[28px] font-extrabold leading-tight text-[var(--l-ink)]">{open ? "It's yours" : ready ? "One is waiting for you" : "Come back tomorrow"}</p>
        <button type="button" onClick={tap} disabled={open || !ready} className={cn("relative block", ready && !open && !reduced && "l-chest")} aria-label="Open the chest">
          {ready || open ? (
            <span className={cn("block origin-bottom transition-transform duration-500", open && "scale-90")}>
              <Chest open={open} c={CHEST.gold} />
            </span>
          ) : (
            <Glyph e="🌙" size={132} />
          )}
        </button>
        {open ? (
          <div className="l-rise flex w-full flex-col items-center gap-3">
            <span className="flex items-center gap-2.5 font-display text-[34px] font-extrabold leading-none text-[var(--l-ink)]">
              <ShellIcon size={36} /> <span className="tabular-nums">+{prize.shells}</span>
            </span>
            {prize.sticker && (
              <span className="flex items-center gap-4 rounded-[22px] bg-[rgba(255,255,255,0.06)] py-3 pl-4 pr-5 text-left shadow-[inset_0_0_0_1px_var(--l-line)]">
                <span className="l-slot" data-have="" style={{ "--ring": prize.shiny ? "#ffd166" : RARITY_COLOR[prize.sticker.rarity] } as React.CSSProperties}>
                  <span className={cn("l-slot__art !h-[76px] !w-[76px]", prize.shiny && "l-shiny")}>
                    <GlyphRow s={prize.sticker.emoji} size={54} />
                  </span>
                </span>
                <span>
                  <span className="l-kicker block">{prize.shiny ? "A shiny sticker" : "A new sticker"}</span>
                  <span className="mt-0.5 block font-display text-[21px] font-extrabold leading-tight text-[var(--l-ink)]">{prize.sticker.name}</span>
                </span>
              </span>
            )}
            <Chunk tone="green" onClick={() => (sfx("tap"), onClose())} className="mt-2 flex h-16 w-full max-w-[260px] items-center justify-center rounded-full font-display text-[22px] font-extrabold">
              Collect
            </Chunk>
          </div>
        ) : ready ? (
          <p className="font-display text-[19px] font-semibold text-[var(--l-ink-2)]">Tap the chest to open it</p>
        ) : (
          <>
            <p className="font-display text-[18px] font-medium leading-snug text-[var(--l-ink-2)]">You opened today&rsquo;s chest. A new one comes every day.</p>
            <Chunk tone="glass" onClick={() => (sfx("tap"), onClose())} className="flex h-14 w-48 items-center justify-center rounded-full font-display text-[19px] font-bold">
              Okay
            </Chunk>
          </>
        )}
      </div>
    </div>
  );
}
