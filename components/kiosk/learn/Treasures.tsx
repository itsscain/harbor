"use client";

import { Glyph, GlyphRow } from "./art/Glyph";
import { useMemo, useState } from "react";
import { BookOpen, Lightbulb } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SubjectId } from "@/lib/learn/types";
import type { KidLearn } from "@/lib/learn/progress";
import { HEROES, HERO_RARITY_COLOR } from "@/lib/learn/heroes";
import { TIER_COLOR, badgeStats, badgesFor, earned, heroCards } from "@/lib/learn/badges";
import { VERSE_BY_ID, refSpoken } from "@/lib/learn/bible";
import { boxOf, isMastered } from "@/lib/learn/mastery";
import { albumProgress, STICKERS } from "@/lib/learn/stickers";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { Chunk, LearnHead } from "./kit";
import { StickerAlbum } from "./StickerAlbum";
import { DECOR_ART, artUrl } from "./tank/art";

// Treasures: everything a child has collected, one tap from Learn home. The sticker album, Bible
// hero cards (flip them over), the trophy room (badges for effort as much as for winning), and the
// verse vault — every memory verse as a gem that glows brighter as it's mastered. (The creatures
// live in My Aquarium.)

export type TreasureTab = "stickers" | "heroes" | "trophies" | "verses";

export function Treasures({
  kid,
  subjects,
  reduced,
  tab: initial,
  onBack,
}: {
  kid: KidLearn;
  subjects: SubjectId[];
  reduced: boolean;
  tab?: TreasureTab;
  onBack: () => void;
}) {
  const faith = subjects.includes("faith") || Object.keys(kid.skills).some((k) => k.startsWith("f:"));
  const [tab, setTab] = useState<TreasureTab>(initial ?? "stickers");
  const cards = useMemo(() => heroCards(kid.lessons), [kid.lessons]);
  const stats = useMemo(() => badgeStats(kid), [kid]);
  const badges = badgesFor(subjects);
  const badgeCount = badges.filter((b) => earned(b, stats)).length;
  const verses = Object.keys(kid.skills).filter((k) => k.startsWith("f:verse:")).length;
  const found = albumProgress(kid.stickers).reduce((n, s) => n + s.found, 0);
  const TABS: { id: TreasureTab; label: string; emoji: string; sub: string; show: boolean }[] = [
    { id: "stickers", label: "Stickers", emoji: "📒", sub: `${found}/${STICKERS.length}`, show: true },
    { id: "heroes", label: "Hero Cards", emoji: "🃏", sub: `${cards.length}/${HEROES.length}`, show: faith },
    { id: "trophies", label: "Trophies", emoji: "🏆", sub: `${badgeCount}/${badges.length}`, show: true },
    { id: "verses", label: "Verse Vault", emoji: "💎", sub: `${verses}`, show: faith },
  ];

  return (
    <div className="l-page">
      <LearnHead
        onBack={() => (sfx("tap"), onBack())}
        // eslint-disable-next-line @next/next/no-img-element
        mark={<img src={artUrl(DECOR_ART.chest)} alt="" width={44} height={37} className="max-w-none" />}
        tone="var(--l-gold)"
        title="Treasures"
        sub="Everything you've collected"
      />
      <div className="l-tabs" role="tablist" aria-label="Treasures">
        {TABS.filter((t) => t.show).map((t) => (
          <Chunk
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            tone={tab === t.id ? "white" : "glass"}
            onClick={() => {
              sfx("pick");
              setTab(t.id);
              void say(t.id === "stickers" ? SAY.stickerBook : t.id === "heroes" ? SAY.heroBinder : t.id === "trophies" ? SAY.trophies : SAY.verseVault);
            }}
            className="l-tab"
          >
            <GlyphRow s={t.emoji} size={30} />
            <span>{t.label}</span>
            <span className="l-tab__count">{t.sub}</span>
          </Chunk>
        ))}
      </div>

      {tab === "stickers" && <StickerAlbum stickers={kid.stickers} onBack={onBack} bare />}
      {tab === "heroes" && <HeroBinder cards={cards} reduced={reduced} />}
      {tab === "trophies" && (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
          {/* Earned first: what they've won is what they came to see. */}
          {[...badges].sort((a, b) => Number(earned(b, stats)) - Number(earned(a, stats))).map((b, i) => {
            const got = earned(b, stats);
            const v = Math.min(b.goal, stats[b.stat]);
            return (
              <div key={b.id} className="l-panel l-trophy l-rise" data-got={got || undefined} data-flat={got ? undefined : ""} style={{ animationDelay: `${Math.min(i, 16) * 22}ms`, "--tone": TIER_COLOR[b.tier] } as React.CSSProperties}>
                <span className="l-trophy__medal">
                  <GlyphRow s={b.emoji} size={56} style={got ? undefined : { filter: "grayscale(1)", opacity: 0.32 }} />
                </span>
                <span className="l-trophy__name">{b.name}</span>
                <span className="l-trophy__desc">{b.desc}</span>
                {got ? (
                  <span className="l-rare">{b.tier}</span>
                ) : b.goal > 1 ? (
                  <span className="mt-auto flex w-full items-center gap-2.5 pt-1">
                    <span className="l-meter min-w-0 flex-1">
                      <span style={{ width: `${(v / b.goal) * 100}%` }} />
                    </span>
                    <span className="l-set__count">
                      {v}/{b.goal}
                    </span>
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      {tab === "verses" && <VerseVault skills={kid.skills} />}
    </div>
  );
}

function HeroBinder({ cards, reduced }: { cards: ReturnType<typeof heroCards>; reduced: boolean }) {
  const [flipped, setFlipped] = useState<string | null>(null);
  const have = new Map(cards.map((c) => [c.hero.id, c]));
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {HEROES.map((h, i) => {
        const card = have.get(h.id);
        const up = flipped === h.id;
        return (
          <button
            key={h.id}
            type="button"
            disabled={!card}
            onClick={() => {
              sfx("whoosh");
              setFlipped(up ? null : h.id);
              if (!up) void say([h.name]);
            }}
            className="l-rise l-hero relative h-[262px] [perspective:1000px]"
            data-have={card ? "" : undefined}
            style={{ animationDelay: `${Math.min(i, 15) * 30}ms` }}
            aria-label={card ? `${h.name} hero card` : "A hero card you haven't found yet"}
          >
            <span className="absolute inset-0 transition-transform duration-500 [transform-style:preserve-3d]" style={{ transform: up ? "rotateY(180deg)" : "none" }}>
              {/* Front: a found hero is their own color; one still to find is a quiet outline. */}
              <span className={cn("l-hero__front", card?.holo && !reduced && "l-shiny")} style={{ "--tone": h.color, "--ring": HERO_RARITY_COLOR[h.rarity] } as React.CSSProperties}>
                <span className="l-hero__rarity">{card?.holo ? "Holo" : h.rarity}</span>
                <span className="l-hero__art">
                  <GlyphRow s={h.emoji} size={92} style={card ? undefined : { filter: "brightness(0) invert(1)", opacity: 0.13 }} />
                </span>
                <span className="w-full">
                  <span className="l-hero__name">{card ? h.name : "Still to find"}</span>
                  <span className="l-hero__trait">{card ? h.trait : "Pass their story"}</span>
                </span>
              </span>
              {/* Back */}
              <span className="l-hero__back l-paper">
                <span className="flex items-center gap-2 font-display text-[18px] font-extrabold leading-tight">
                  <GlyphRow s={h.emoji} size={34} /> {h.name}
                </span>
                <span className="font-reading text-[15px] font-semibold leading-snug">{h.fact}</span>
                <span className="flex items-center gap-1.5 rounded-xl bg-[rgba(19,35,58,0.07)] px-2.5 py-1.5 font-display text-[14px] font-bold text-[var(--l-ink-2)]">
                  <BookOpen className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} aria-hidden /> {h.ref}
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Every verse met, as a gem: learning (blue) → strong (green) → mastered (gold crown). */
function VerseVault({ skills }: { skills: KidLearn["skills"] }) {
  const list = Object.entries(skills)
    .filter(([k]) => k.startsWith("f:verse:"))
    .map(([k, s]) => ({ v: VERSE_BY_ID.get(k.slice(8)), s }))
    .filter((x): x is { v: NonNullable<typeof x.v>; s: typeof x.s } => !!x.v)
    .sort((a, b) => boxOf(b.s) - boxOf(a.s));
  const [open, setOpen] = useState<string | null>(null);
  const mastered = list.filter((x) => isMastered(x.s)).length;
  if (!list.length)
    return (
      <div className="l-panel l-empty" data-flat>
        <Glyph e="💎" size={84} />
        <p className="l-empty__title">Your vault is ready</p>
        <p className="l-empty__sub">Every memory verse you learn on the Lighthouse voyage becomes a gem here. It shines brighter as you master it.</p>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="font-display text-[18px] font-semibold text-[var(--l-ink-2)]">
        <b className="font-extrabold text-[var(--l-ink)]">{list.length}</b> verse{list.length === 1 ? "" : "s"} in your heart · <b className="font-extrabold text-[var(--l-ink)]">{mastered}</b> mastered
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {list.map(({ v, s }) => {
          const tier = isMastered(s) ? "gold" : boxOf(s) >= 1 ? "green" : "blue";
          const color = tier === "gold" ? "#e0a21a" : tier === "green" ? "#22c59b" : "#1cb0f6";
          const isOpen = open === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                sfx("pick");
                setOpen(isOpen ? null : v.id);
                if (!isOpen) void say([v.text, { gap: 250 }, refSpoken(v.ref)]);
              }}
              className="l-chunk l-paper flex items-start gap-3.5 rounded-[24px] p-4 text-left"
              aria-expanded={isOpen}
            >
              <span className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl", tier === "gold" && "l-shiny")} style={{ background: `${color}22`, boxShadow: `0 0 0 3px ${color}` }}>
                <Glyph e={tier === "gold" ? "👑" : "💎"} size={46} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 font-display text-lg font-extrabold text-[var(--l-ink)]">
                  {v.pic && <GlyphRow s={v.pic} size={28} />} {v.ref}
                  <span className="l-rare ml-1.5" style={{ "--ring": color } as React.CSSProperties}>
                    {tier === "gold" ? "Mastered" : tier === "green" ? "Getting strong" : "Learning"}
                  </span>
                </span>
                <span className={cn("block font-reading text-[17px] font-bold leading-snug text-[#3b2a14]", !isOpen && "line-clamp-2")}>{v.text}</span>
                {isOpen && (
                  <span className="mt-2.5 flex items-start gap-2 rounded-xl bg-[rgba(19,35,58,0.07)] px-3 py-2 font-display text-[15px] font-semibold leading-snug">
                    <Lightbulb className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--l-ink-2)]" strokeWidth={2.2} aria-hidden /> {v.meaning}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
