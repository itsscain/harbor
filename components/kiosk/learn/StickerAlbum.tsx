"use client";

import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { RARITY_COLOR, RARITY_LABEL, albumProgress, stickersInSet, type StickerSet } from "@/lib/learn/stickers";
import { sfx } from "@/lib/learn/sfx";
import { Chunk, LearnHead } from "./kit";
import { Glyph, GlyphRow } from "./art/Glyph";

// The sticker album: twelve sets to fill, each sticker common to legendary, and a rare shiny
// version of every one. Every sticker is a drawn, die-cut sticker (a white edge and a ring in its
// rarity's color); finished sets get a gold badge (and paid 60 shells when they filled). Unfound
// stickers show as mystery silhouettes, so there's always something to hunt for.

export function StickerAlbum({ stickers, onBack, bare }: { stickers: Record<string, number>; onBack: () => void; bare?: boolean }) {
  const [open, setOpen] = useState<StickerSet | null>(null);
  const sets = albumProgress(stickers);
  const found = sets.reduce((n, s) => n + s.found, 0);
  const total = sets.reduce((n, s) => n + s.total, 0);
  const shinies = Object.keys(stickers).filter((k) => k.endsWith("*")).length;

  return (
    <div className={cn("flex w-full flex-col gap-4", bare ? "" : "l-page")}>
      {!bare && (
        <LearnHead
          onBack={() => (sfx("tap"), open ? setOpen(null) : onBack())}
          mark={<GlyphRow s={open ? open.emoji : "📒"} size={36} />}
          tone={open ? open.color : "var(--l-gold)"}
          title={open ? open.name : "Sticker album"}
          sub={`${found} of ${total} found${shinies > 0 ? ` · ${shinies} shiny` : ""}`}
        />
      )}
      {bare && open && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => (sfx("tap"), setOpen(null))} className="l-pill !justify-start !pl-3">
            <ArrowLeft className="h-5 w-5" strokeWidth={2.6} aria-hidden />
            <GlyphRow s={open.emoji} size={30} />
            <span className="text-[19px] font-bold">{open.name}</span>
          </button>
          <span className="font-display text-[17px] font-semibold text-[var(--l-ink-2)]">
            {sets.find((x) => x.set.id === open.id)?.found ?? 0} of {sets.find((x) => x.set.id === open.id)?.total ?? 0} found
          </span>
        </div>
      )}

      {!open ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {sets.map(({ set, found: f, total: t, complete }, i) => (
            <Chunk
              key={set.id}
              tone="glass"
              onClick={() => (sfx("pick"), setOpen(set))}
              className="l-set l-rise"
              style={{ animationDelay: `${i * 35}ms`, "--tone": set.color } as React.CSSProperties}
              aria-label={`${set.name}. ${f} of ${t} found${complete ? ". Complete" : ""}`}
            >
              {complete && (
                <span className="l-set__done">
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> Complete
                </span>
              )}
              <span className="l-set__mark">
                <GlyphRow s={set.emoji} size={64} />
              </span>
              <span className="l-set__name">{set.name}</span>
              <span className="flex w-full items-center gap-2.5">
                <span className="l-meter min-w-0 flex-1">
                  <span style={{ width: `${(f / t) * 100}%` }} />
                </span>
                <span className="l-set__count">
                  {f}/{t}
                </span>
              </span>
            </Chunk>
          ))}
        </div>
      ) : (
        <div className="l-panel l-album" data-flat style={{ "--tone": open.color } as React.CSSProperties}>
          {stickersInSet(open.id).map((s, i) => {
            const n = stickers[s.id] ?? 0;
            const shiny = (stickers[`${s.id}*`] ?? 0) > 0;
            const have = n > 0 || shiny;
            const ring = shiny ? "#ffd166" : RARITY_COLOR[s.rarity];
            return (
              <div key={s.id} className="l-pop-in l-slot" data-have={have || undefined} style={{ animationDelay: `${Math.min(i, 18) * 25}ms`, "--ring": ring } as React.CSSProperties}>
                {/* A die-cut sticker: a white edge, then a ring in its rarity's color. One still to find is a quiet well. */}
                <span className={cn("l-slot__art", shiny && "l-shiny")}>
                  <GlyphRow s={s.emoji} size={72} style={have ? (shiny ? { filter: "drop-shadow(0 0 7px rgba(255,209,102,0.9)) saturate(1.2)" } : undefined) : { filter: "brightness(0) invert(1)", opacity: 0.13 }} />
                  {shiny && <Glyph e="✨" size={28} className="absolute -right-2 -top-2" />}
                  {n > 1 && <span className="l-slot__count">×{n}</span>}
                </span>
                <span className="l-slot__name">{have ? s.name : "Still to find"}</span>
                <span className="l-rare">{shiny ? "Shiny" : RARITY_LABEL[s.rarity]}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
