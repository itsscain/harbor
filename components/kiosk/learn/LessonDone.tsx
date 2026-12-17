"use client";

import { Glyph, GlyphRow } from "./art/Glyph";
import { LessonBackdrop } from "./LessonScene";
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Lesson, Unit } from "@/lib/learn/types";
import { RARITY_COLOR, RARITY_LABEL, type ChestKind, type Sticker, type StickerSet } from "@/lib/learn/stickers";
import { HERO_RARITY_COLOR, type Hero } from "@/lib/learn/heroes";
import type { Badge } from "@/lib/learn/badges";
import { TIER_COLOR } from "@/lib/learn/badges";
import type { Creature, Egg } from "@/lib/learn/reef";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx, buzz } from "@/lib/learn/sfx";
import { XP_PER_LEVEL } from "@/lib/learn/progress";
import type { BoatLook } from "@/lib/learn/meta";
import { Confetti } from "../Confetti";
import { Chunk, Ring, ShellIcon } from "./kit";
import { SideBoat } from "./KidBoat";
import { useLater } from "./acts/common";
import { CreatureView } from "./tank/CreatureView";
import { artUrl, eggArt } from "./tank/art";
import { UnlockCard } from "./music/studio/UnlockCard";

// The payoff. Passed: stars land one by one, shells count up, the XP bar fills (sometimes a
// level up), and a treasure chest — wood, silver or gold by how well it went — wobbles until
// it's tapped open for a surprise sticker (rare, epic, legendary, sometimes shiny). Then the
// daily goal, streak, and any island finished. Not passed yet: no gloom — "so close", the score,
// and two clear ways forward: a quick Practice Cove on the tricky bits, or try again.

export type DoneInfo = {
  passed: boolean;
  stars: number;
  correct: number;
  total: number;
  label: string;
  shells: number;
  chest: ChestKind | null;
  sticker: Sticker | null;
  shiny: boolean;
  newSticker: boolean;
  xpBefore: number;
  xpGain: number;
  goal: { before: number; after: number; target: number };
  streak: { before: number; after: number };
  wallStars: number;
  setDone: StickerSet | null;
  worldDone: Unit | null;
  nextWorld: Unit | null;
  canPractice: boolean;
  /** A Bible hero card won (or turned holo by a perfect replay). */
  card?: { hero: Hero; holo: boolean; upgrade: boolean } | null;
  /** Eggs this level earned (hatch them in the reef). */
  eggs?: Egg[];
  badges?: Badge[];
  /** A real-world mission from this island. */
  challenge?: string | null;
  /** The reef buddy (and the stage it just grew into, if it did). */
  buddy?: { creature: Creature; grew: string | null } | null;
  /** Music: what this level added to the child's Studio ("drum:snare", "note:la"…). */
  unlocked?: string[];
};

type Phase = "stars" | "chest" | "open" | "summary";
export const CHEST: Record<ChestKind, { body: string; dark: string; band: string; name: string }> = {
  wood: { body: "#b8692a", dark: "#97521d", band: "#ffc83d", name: "Treasure chest" },
  silver: { body: "#9aa9bd", dark: "#738399", band: "#e8eef6", name: "Silver chest" },
  gold: { body: "#f2b52a", dark: "#c98a0c", band: "#fff1b3", name: "Golden chest" },
};

export function LessonDone({
  lesson,
  info,
  accent,
  look,
  reduced,
  next,
  onNext,
  onRetry,
  onPractice,
  onHome,
  onHatch,
  onStudio,
}: {
  lesson: Lesson;
  info: DoneInfo;
  accent: string;
  look: BoatLook;
  reduced: boolean;
  next: Lesson | null;
  onNext: () => void;
  onRetry: () => void;
  onPractice: () => void;
  onHome: () => void;
  onHatch?: () => void;
  /** Music: open the Studio to try what was just unlocked. */
  onStudio?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("stars");
  const [shown, setShown] = useState(0);
  const [shellCount, setShellCount] = useState(0);
  const [xpFill, setXpFill] = useState(info.xpBefore % XP_PER_LEVEL);
  const [levelUp, setLevelUp] = useState(false);
  const [party, setParty] = useState(0);
  const later = useLater();
  const levelBefore = Math.floor(info.xpBefore / XP_PER_LEVEL) + 1;
  const levelAfter = Math.floor((info.xpBefore + info.xpGain) / XP_PER_LEVEL) + 1;
  const goalHit = info.goal.before < info.goal.target && info.goal.after >= info.goal.target;
  // Something finished is said first; what the level brought follows it.
  const first = !!(info.setDone || info.worldDone || goalHit || info.streak.after > info.streak.before);
  const treatAt = first ? 1700 : 900;

  const countShells = () => {
    const steps = Math.min(20, info.shells);
    for (let k = 1; k <= steps; k++)
      later(() => {
        setShellCount(Math.round((info.shells * k) / steps));
        sfx("tick", k);
      }, k * 45);
    later(() => info.shells > 0 && sfx("coin"), steps * 45 + 60);
  };

  useEffect(() => {
    if (!info.passed) {
      sfx("soft-fail");
      later(() => void say(SAY.almost), 300);
      later(() => countShells(), 900);
      later(() => setPhase("summary"), 1800);
      return;
    }
    later(() => void say(info.stars >= 3 ? SAY.perfect : SAY.lessonDone), 250);
    for (let k = 0; k < 3; k++)
      later(() => {
        setShown(k + 1);
        if (k < info.stars) {
          sfx("star");
          buzz(16);
        }
      }, 550 + k * 380);
    if (info.stars >= 3) later(() => setParty((p) => p + 1), 1700);
    later(() => countShells(), 1800);
    later(() => {
      if (levelAfter > levelBefore) {
        setXpFill(XP_PER_LEVEL);
        later(() => {
          setLevelUp(true);
          setXpFill((info.xpBefore + info.xpGain) % XP_PER_LEVEL);
          sfx("levelup");
          setParty((p) => p + 1);
          void say(SAY.levelUp);
        }, 750);
      } else setXpFill((info.xpBefore + info.xpGain) % XP_PER_LEVEL);
    }, 2600);
    later(() => {
      setPhase(info.chest ? "chest" : "summary");
      if (info.chest) void say(SAY.openChest);
    }, levelAfter > levelBefore ? 4600 : 3500);
    // Runs once: the celebration is a fixed sequence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openChest = () => {
    if (phase !== "chest" || !info.sticker) return;
    setPhase("open");
    sfx("chest");
    buzz([0, 30, 40, 60]);
    const r = info.sticker.rarity;
    later(() => {
      sfx(r === "legendary" || info.shiny ? "legendary" : "sticker");
      if (r !== "common" || info.shiny) setParty((p) => p + 1);
      void say(info.shiny ? SAY.shinySticker : r === "legendary" ? SAY.legendarySticker : r === "epic" ? SAY.epicSticker : r === "rare" ? SAY.rareSticker : SAY.newSticker);
    }, 650);
    later(() => {
      setPhase("summary");
      if (info.setDone) {
        sfx("goal");
        setParty((p) => p + 1);
        later(() => void say(SAY.setComplete), 500);
      } else if (info.worldDone) {
        sfx("levelup");
        setParty((p) => p + 1);
        later(() => void say(SAY.worldDone), 500);
      } else if (goalHit) {
        sfx("goal");
        setParty((p) => p + 1);
        later(() => void say(SAY.goalDone), 400);
      } else if (info.streak.after > info.streak.before) later(() => void say(SAY.streakUp), 400);
      // Then the extra treasures, one at a time.
      const treat = info.card ? (info.card.holo ? SAY.shinyCard : SAY.newCard) : info.unlocked?.length ? SAY.studioUnlock : info.eggs?.length ? SAY.newEgg : info.badges?.length ? SAY.newBadge : info.buddy?.grew ? SAY.buddyGrew : null;
      if (treat) {
        later(() => {
          sfx(info.card?.holo || info.badges?.length || info.unlocked?.length ? "legendary" : "sticker");
          setParty((p) => p + 1);
        }, treatAt);
        later(() => void say(treat), treatAt + 300);
      }
      if (info.challenge) later(() => void say([SAY.challenge, { gap: 250 }, info.challenge!]), treatAt + (treat ? 2900 : 900));
    }, 2700);
  };

  const s = info.sticker;
  const ring = s ? RARITY_COLOR[s.rarity] : "var(--l-blue)";
  const chest = info.chest ? CHEST[info.chest] : null;
  const summary = phase === "summary";
  const brought = info.passed && !!(s || info.setDone || info.worldDone || info.card || info.eggs?.length || info.badges?.length || info.buddy || info.challenge || info.unlocked?.length);
  return (
    <div className="fixed inset-0 z-[46] flex flex-col">
      <div className="pointer-events-none fixed inset-0">
        <LessonBackdrop subject={lesson.subject} reduced={reduced} open />
      </div>
      <div className="relative">{party > 0 && !reduced && <Confetti key={party} count={info.shiny || s?.rarity === "legendary" ? 80 : 44} spread={460} accent={accent} />}</div>
      <div className="l-donelist relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[1120px] flex-col items-center justify-center gap-5 px-6 pb-[22px] pt-5">
          <div className="flex items-center gap-4">
            <SideBoat look={look} size={100} bob={!reduced} showTrail />
            <div>
              <p className={cn("font-display text-[50px] font-extrabold leading-none tracking-tight", info.passed && info.stars >= 3 ? "text-[var(--l-gold)]" : "text-[var(--l-ink)]")}>
                {!info.passed ? "So close" : info.stars >= 3 ? "Perfect" : lesson.kind === "boss" ? "Boss beaten" : "Level complete"}
              </p>
              <p className="mt-2 flex items-center gap-2.5 text-[19px] font-medium text-[var(--l-ink-2)]">
                <span className="l-paper flex h-9 w-9 items-center justify-center rounded-full">
                  <GlyphRow s={lesson.emoji} size={24} />
                </span>
                <span>
                  <b className="font-bold text-[var(--l-ink)]">{info.label}</b> · {lesson.title}
                </span>
              </p>
            </div>
          </div>

          <div className={cn("grid w-full items-center gap-4 lg:gap-10", brought && "lg:grid-cols-2")}>
            {/* (Stays at the top when the list beside it is longer.) */}
            <div className="flex flex-col items-center gap-4 lg:sticky lg:top-4 lg:self-start">
              {/* Stars */}
              <div className="relative flex items-end gap-2">
                {info.passed && <span className="pointer-events-none absolute left-1/2 top-1/2 h-[260px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: "radial-gradient(ellipse, rgba(246,196,83,0.26) 0%, transparent 66%)" }} />}
                {[0, 1, 2].map((k) => (
                  <span key={k} className={cn("relative block", k < shown && "l-star-in", k !== 1 && "translate-y-2")} style={{ opacity: !info.passed || k < shown ? 1 : 0 }}>
                    <Glyph e="⭐" size={k === 1 ? 124 : 98} style={{ filter: k < info.stars ? "drop-shadow(0 10px 18px rgba(246,196,83,0.4))" : "grayscale(1) brightness(0.55) opacity(0.5)" }} />
                  </span>
                ))}
              </div>
              {!info.passed && (
                <div className="l-rise l-panel max-w-[560px] rounded-[26px] px-7 py-5 text-center">
                  <p className="font-display text-2xl font-extrabold text-[var(--l-ink)]">
                    You got {info.correct} of {info.total} on the first try.
                  </p>
                  <p className="mt-1.5 text-[19px] font-medium text-[var(--l-ink-2)]">Get {Math.ceil(info.total * 0.6)} to pass. A little practice and you&rsquo;ve got it.</p>
                </div>
              )}

              {/* Shells */}
              <div className="l-panel flex items-center gap-3 rounded-full py-2 pl-2.5 pr-7">
                <span className="l-paper flex h-[52px] w-[52px] items-center justify-center rounded-full">
                  <ShellIcon size={38} />
                </span>
                <span className="font-display text-[36px] font-extrabold leading-none tabular-nums text-[var(--l-ink)]">+{shellCount}</span>
                <span className="font-display text-lg font-semibold text-[var(--l-ink-2)]">shells</span>
              </div>

              {/* How far that got them: the level, then today's goal, the days in a row and the store.
                  (The second row keeps its place from the start, so nothing moves when it fills in.) */}
              {info.passed && (
                <div className="l-panel w-full max-w-[540px] rounded-[26px] px-5 pb-4 pt-4">
                  <div className="flex items-center justify-between font-display font-bold text-[var(--l-ink)]">
                    <span className="text-lg">
                      {/* (Just the number: "Deckhand", "Sailor"… are the wall's ranks now, lib/voyage.ts.) */}
                      {levelUp ? `Level up. Learn level ${levelAfter}` : `Learn level ${levelBefore}`}
                    </span>
                    <span className="rounded-full bg-[color-mix(in_srgb,var(--l-violet)_26%,transparent)] px-3 py-1 text-[16px] font-bold leading-none tabular-nums text-[var(--l-violet-ink)]">+{info.xpGain} XP</span>
                  </div>
                  <div className="l-meter mt-3 !h-[10px]" style={{ "--tone": "var(--l-violet)" } as CSSProperties}>
                    <span style={{ width: `${(xpFill / XP_PER_LEVEL) * 100}%` }} />
                  </div>
                  <div className="l-tally" data-on={phase !== "stars" || undefined}>
                    <span>
                      <Ring value={info.goal.after / info.goal.target} size={46} stroke={6} color="var(--l-green)" track="var(--l-card-3)">
                        <Glyph e={info.goal.after >= info.goal.target ? "✅" : "🎯"} size={24} />
                      </Ring>
                      <span>
                        <b>{Math.min(info.goal.after, info.goal.target)} of {info.goal.target}</b>
                        {goalHit ? "goal met" : "today"}
                      </span>
                    </span>
                    {info.streak.after > 0 && (
                      <span>
                        <Glyph e="🔥" size={34} className="l-flame" />
                        <span>
                          <b>{info.streak.after}</b>
                          {info.streak.after === 1 ? "day" : "days in a row"}
                        </span>
                      </span>
                    )}
                    {info.wallStars > 0 && (
                      <span>
                        <Glyph e="⭐" size={34} />
                        <span>
                          <b>+{info.wallStars}</b>
                          for your store
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Treasure chest → sticker, then the list of everything this level brought */}
            {brought && summary && <Prizes info={info} ring={ring} late={treatAt} reduced={reduced} onHatch={onHatch} onStudio={onStudio} />}
            {info.passed && !summary && phase !== "stars" && chest && s && (
              <div className="relative flex h-[404px] w-full items-end justify-center">
                {phase !== "chest" && (
                  <>
                    <div className="pointer-events-none absolute left-1/2 top-[32%] h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: `radial-gradient(circle, ${ring}55 0%, transparent 62%)` }} />
                    {!reduced && (
                      <div
                        className="l-rays pointer-events-none absolute left-1/2 top-[32%] h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20"
                        style={{ background: "repeating-conic-gradient(rgba(255,255,255,0.55) 0deg 9deg, transparent 9deg 30deg)", WebkitMaskImage: "radial-gradient(circle, #000 30%, transparent 70%)", maskImage: "radial-gradient(circle, #000 30%, transparent 70%)" } as CSSProperties}
                      />
                    )}
                  </>
                )}
                <button type="button" onClick={openChest} disabled={phase !== "chest"} className={cn("relative z-[1] flex flex-col items-center gap-3", phase === "chest" && "l-rise mb-16")} aria-label={`Open the ${chest.name}`}>
                  <span className={cn("block origin-bottom transition-transform duration-500 ease-[var(--ease-tide)]", phase === "chest" ? !reduced && "l-chest" : "scale-[0.62]")}>
                    <Chest open={phase !== "chest"} c={chest} />
                  </span>
                  {phase === "chest" && (
                    <span className="l-pulse l-panel rounded-full px-6 py-2.5 font-display text-xl font-bold text-[var(--l-ink)]">
                      {info.chest === "gold" ? "A golden chest. Tap to open it" : info.chest === "silver" ? "A silver chest. Tap to open it" : "Tap to open it"}
                    </span>
                  )}
                </button>
                {phase !== "chest" && (
                  <div className="absolute left-1/2 top-3 z-[2] flex -translate-x-1/2 flex-col items-center">
                    {/* The sticker itself: a die-cut sticker with a white edge, in its rarity's ring. */}
                    <div className={cn("l-pop-in relative flex h-[176px] w-[176px] items-center justify-center overflow-hidden rounded-full", info.shiny && "l-shiny")} style={{ background: `radial-gradient(circle at 35% 30%, #ffffff, color-mix(in srgb, ${ring} 26%, #fffdf8))`, boxShadow: `0 0 0 8px #fffdf8, 0 0 0 13px ${info.shiny ? "var(--l-gold)" : ring}, 0 34px 50px -14px rgba(0,0,0,0.75)`, animationDelay: "450ms" }}>
                      <GlyphRow s={s.emoji} size={128} style={{ filter: info.shiny ? "drop-shadow(0 0 12px #f6c453) saturate(1.3)" : "drop-shadow(0 8px 10px rgba(19,35,58,0.22))" }} />
                    </div>
                    {info.newSticker && <span className="l-pop-in absolute -right-3 top-0 rounded-full bg-[var(--l-gold)] px-3.5 py-1.5 font-display text-[16px] font-bold leading-none text-[#4a3200] shadow-[0_10px_18px_-10px_rgba(0,0,0,0.8)]">New</span>}
                    <div className="l-rise mt-6 flex items-center justify-center gap-2.5 whitespace-nowrap" style={{ animationDelay: "650ms" }}>
                      <span className="font-display text-[25px] font-extrabold leading-tight text-[var(--l-ink)]">
                        {info.shiny && <Glyph e="✨" size={28} className="mr-1.5 inline-block align-[-0.3em]" />}
                        {info.shiny ? "Shiny " : ""}
                        {s.name}
                      </span>
                      <span className="l-rare !text-[16px]" style={{ "--ring": ring } as CSSProperties}>
                        {RARITY_LABEL[s.rarity]}
                      </span>
                    </div>
                    {!info.newSticker && <span className="l-rise mt-1 text-[17px] font-medium text-[var(--l-ink-2)]">You had this one, so here are 3 bonus shells</span>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* What's next: always on the screen, whatever the prizes above need. (Its place is kept from
          the start, so the stars don't jump when it arrives.) */}
      <div className="l-donebar">
        {summary && (
          <div className="l-rise flex w-full max-w-[1120px] flex-wrap-reverse items-center justify-center gap-3">
            <Chunk tone="ghost" onClick={() => (sfx("tap"), onHome())} className="flex h-16 items-center justify-center rounded-full px-8 font-display text-[19px] font-bold">
              Back to the map
            </Chunk>
            {info.passed ? (
              <>
                {info.stars < 3 && (
                  <Chunk tone="glass" onClick={() => (sfx("pick"), onRetry())} className="flex h-16 items-center justify-center gap-2.5 rounded-full px-7 font-display text-[19px] font-bold">
                    <Glyph e="⭐" size={28} /> Try for 3 stars
                  </Chunk>
                )}
                {next && (
                  <Chunk tone="green" onClick={() => (sfx("pick"), onNext())} className="flex h-[72px] min-w-[min(100%,380px)] items-center justify-center gap-3 rounded-full px-9 font-display text-[24px] font-extrabold">
                    Next: <GlyphRow s={next.emoji} size={38} /> {next.title}
                  </Chunk>
                )}
              </>
            ) : (
              <>
                <Chunk tone={info.canPractice ? "glass" : "green"} onClick={() => (sfx("pick"), onRetry())} className={cn("flex items-center justify-center gap-2.5 rounded-full font-display font-bold", info.canPractice ? "h-16 px-7 text-[19px]" : "h-[72px] px-10 text-[24px]")}>
                  <Glyph e="🔁" size={info.canPractice ? 26 : 34} /> Try the level again
                </Chunk>
                {info.canPractice && (
                  <Chunk tone="teal" onClick={() => (sfx("pick"), onPractice())} className="flex h-[72px] items-center justify-center gap-3 rounded-full px-9 font-display text-[24px] font-extrabold">
                    <Glyph e="🏝️" size={40} /> Practice the tricky ones
                  </Chunk>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** One thing the level brought: its picture, what it is, and what it's called. */
function Prize({ art, kicker, name, note, end, wide, paper, delay = 0, children }: { art?: ReactNode; kicker: string; name?: ReactNode; note?: ReactNode; end?: ReactNode; wide?: boolean; paper?: boolean; delay?: number; children?: ReactNode }) {
  return (
    <div className={cn("l-prize l-rise", paper ? "l-paper" : "l-panel")} data-wide={wide || undefined} style={{ animationDelay: `${delay}ms` }}>
      {art && <span className="l-prize__art">{art}</span>}
      <span className="min-w-0 flex-1">
        <span className={cn("l-kicker block", paper && "!text-[var(--l-gold-ink)]")}>{kicker}</span>
        {name && <span className="l-prize__name">{name}</span>}
        {note && <span className="l-prize__note">{note}</span>}
        {children}
      </span>
      {end && <span className="l-prize__end">{end}</span>}
    </div>
  );
}

/** Everything the level brought, in one list beside the stars: all of it in view, nothing to scroll
 *  for. What a child can do something with (an egg, a new sound) has its button right there. */
function Prizes({ info, ring, late, reduced, onHatch, onStudio }: { info: DoneInfo; ring: string; late: number; reduced: boolean; onHatch?: () => void; onStudio?: () => void }) {
  const s = info.sticker;
  const small = (info.card ? 1 : 0) + (info.badges?.length ?? 0) + (info.buddy?.grew ? 1 : 0);
  // The buddy always cheers when there's a place for it (the tiles go two by two).
  const buddy = info.buddy && (info.buddy.grew || small % 2 === 1) ? info.buddy : null;
  const tiles = small + (buddy && !info.buddy?.grew ? 1 : 0);
  const lone = tiles % 2 === 1;
  const rows = [s, info.worldDone, info.setDone, info.eggs?.length, info.challenge].filter(Boolean).length + (info.unlocked?.length ? 2 : 0) + Math.ceil(tiles / 2);
  const shells = (n: number) => (
    <>
      +{n} <ShellIcon size={28} />
    </>
  );
  let k = 0;
  const at = () => late - 200 + 130 * k++;
  return (
    <div className="l-prizes" data-many={rows >= 5 || undefined}>
      {s && (
        <Prize
          wide
          art={
            <span className={cn("l-prize__sticker", info.shiny && !reduced && "l-shiny")} style={{ background: `radial-gradient(circle at 35% 30%, #ffffff, color-mix(in srgb, ${ring} 26%, #fffdf8))`, boxShadow: `0 0 0 4px #fffdf8, 0 0 0 7px ${info.shiny ? "var(--l-gold)" : ring}` }}>
              <GlyphRow s={s.emoji} size={54} />
            </span>
          }
          kicker={info.newSticker ? "New sticker" : "A sticker you had"}
          name={`${info.shiny ? "Shiny " : ""}${s.name}`}
          note={info.newSticker ? undefined : "So here are 3 bonus shells"}
          end={
            <span className="l-rare !text-[16px]" style={{ "--ring": ring } as CSSProperties}>
              {RARITY_LABEL[s.rarity]}
            </span>
          }
        />
      )}
      {info.worldDone && (
        <Prize
          wide
          delay={150}
          art={<Glyph e="🏝️" size={58} />}
          kicker="Island complete"
          name={info.worldDone.title}
          note={
            info.nextWorld && (
              <span className="inline-flex items-center gap-1.5">
                Next: <GlyphRow s={info.nextWorld.emoji} size={22} /> {info.nextWorld.title}
              </span>
            )
          }
          end={shells(100)}
        />
      )}
      {info.setDone && <Prize wide delay={250} art={<GlyphRow s={info.setDone.emoji} size={54} />} kicker="Sticker set complete" name={info.setDone.name} end={shells(60)} />}
      {!!info.unlocked?.length && <UnlockCard keys={info.unlocked} delay={at()} onStudio={onStudio} />}
      {!!info.eggs?.length && (
        <Prize
          wide
          delay={at()}
          art={
            <span className={cn("block", !reduced && "l-chest")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={artUrl(eggArt(info.eggs[0].tier))} alt="" width={46} height={58} />
            </span>
          }
          kicker={info.eggs.length > 1 ? `${info.eggs.length} new eggs` : "New egg"}
          name={info.eggs[0].why}
          end={
            onHatch && (
              <Chunk tone="gold" onClick={() => (sfx("pick"), onHatch())} className="flex h-[52px] items-center rounded-full px-6 font-display text-[18px] font-bold">
                Hatch it
              </Chunk>
            )
          }
        />
      )}
      {info.card && (
        <Prize
          wide={lone && small === 1}
          delay={at()}
          art={
            // The card itself, small: the hero's own color, the same as in the binder.
            <span
              className={cn("relative flex h-[74px] w-[56px] items-center justify-center overflow-hidden rounded-[13px]", info.card.holo && !reduced && "l-shiny")}
              style={{ background: `linear-gradient(165deg, rgba(255,255,255,0.2), transparent 46%, rgba(4,10,20,0.3)), ${info.card.hero.color}`, boxShadow: `inset 0 0 0 2px rgba(255,255,255,0.46), 0 0 0 2px ${HERO_RARITY_COLOR[info.card.hero.rarity]}` }}
            >
              <GlyphRow s={info.card.hero.emoji ?? ""} size={42} />
            </span>
          }
          kicker={info.card.upgrade ? "Now holo" : info.card.holo ? "Holo hero card" : "Hero card"}
          name={info.card.hero.name}
          note={info.card.hero.trait}
        />
      )}
      {info.badges?.map((b, i) => (
        <Prize
          key={b.id}
          wide={lone && i === info.badges!.length - 1 && !(small === 1 && info.card)}
          delay={at()}
          art={
            <span className={cn("flex h-[60px] w-[60px] items-center justify-center rounded-full", !reduced && "l-shiny")} style={{ boxShadow: `0 0 0 3px ${TIER_COLOR[b.tier]}`, background: `${TIER_COLOR[b.tier]}22` }}>
              <GlyphRow s={b.emoji} size={40} />
            </span>
          }
          kicker="New badge"
          name={b.name}
        />
      ))}
      {buddy && (
        <Prize
          wide={lone && small === 1 && !!buddy.grew && !info.card && !info.badges?.length}
          delay={at()}
          art={<CreatureView id={buddy.creature.id} size={64} react={buddy.grew ? 1 : 0} animate={!reduced} />}
          kicker={buddy.grew ? "Buddy grew" : "Your buddy"}
          name={buddy.creature.name}
          note={buddy.grew ? `Now ${buddy.grew}` : "Cheering for you"}
        />
      )}
      {info.challenge && <Prize wide paper delay={at() + 200} art={<Glyph e="⚓" size={46} />} kicker="Captain's challenge for today" name={info.challenge} />}
    </div>
  );
}

/** A treasure chest in its tier's colors, in the house style: closed, or with its lid tipped back
 *  and the treasure showing. */
export function Chest({ open, c }: { open: boolean; c: (typeof CHEST)[ChestKind] }) {
  const OL = "#2a2f45";
  const id = useId();
  const ease = "420ms cubic-bezier(0.34, 1.4, 0.64, 1)";
  return (
    <svg viewBox="0 0 200 175" width="220" height="192" aria-hidden>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.body} />
          <stop offset="1" stopColor={c.dark} />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="0.4" stopColor={c.body} />
          <stop offset="1" stopColor={c.dark} />
        </linearGradient>
        <radialGradient id={`${id}g`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff7b0" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffd23a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="165" rx="80" ry="8" fill="rgba(0,10,24,0.34)" />
      {/* Open: the inside of the lid, up behind, and what's in the chest. */}
      <g style={{ transformOrigin: "100px 82px", transform: open ? "none" : "scaleY(0.12)", opacity: open ? 1 : 0, transition: `transform ${ease}, opacity 140ms` }}>
        <path d="M24 84 L24 54 Q24 16 100 16 Q176 16 176 54 L176 84 Z" fill={c.dark} stroke={OL} strokeWidth="4" strokeLinejoin="round" />
        <path d="M37 84 L37 57 Q37 29 100 29 Q163 29 163 57 L163 84 Z" fill="#33203a" opacity="0.62" />
        <path d="M50 84 L50 42 Q57 38 66 36 L66 84 Z M134 84 L134 36 Q143 38 150 42 L150 84 Z" fill={c.band} opacity="0.34" />
        <path d="M30 56 Q31 22 100 22 Q169 22 170 56" fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="100" cy="74" rx="84" ry="44" fill={`url(#${id}g)`} />
        {[[58, 84, 10], [80, 78, 12], [103, 80, 13], [126, 77, 11], [146, 84, 10], [92, 86, 11], [115, 87, 11], [70, 88, 10], [136, 88, 10]].map(([x, y, r]) => (
          <g key={`${x}${y}`}>
            <circle cx={x} cy={y} r={r} fill="#ffd454" stroke="#b97d12" strokeWidth="2.5" />
            <circle cx={x - r * 0.28} cy={y - r * 0.3} r={r * 0.3} fill="#fff6cf" />
          </g>
        ))}
      </g>
      <rect x="26" y={open ? 88 : 78} width="148" height={open ? 70 : 80} rx="14" fill={`url(#${id}b)`} stroke={OL} strokeWidth="4" />
      <path d="M30 108 H170 M30 130 H170" stroke={c.dark} strokeWidth="3" opacity="0.55" />
      <rect x="48" y={open ? 90 : 80} width="18" height={open ? 66 : 76} fill={c.band} stroke={OL} strokeWidth="3" />
      <rect x="134" y={open ? 90 : 80} width="18" height={open ? 66 : 76} fill={c.band} stroke={OL} strokeWidth="3" />
      {/* Closed: the lid. */}
      <g style={{ transformOrigin: "100px 82px", transform: open ? "translateY(-10px) scaleY(0.4)" : "none", opacity: open ? 0 : 1, transition: `transform 260ms ease-out, opacity 160ms` }}>
        <path d="M26 82 L26 58 Q26 24 100 24 Q174 24 174 58 L174 82 Z" fill={`url(#${id}l)`} stroke={OL} strokeWidth="4" strokeLinejoin="round" />
        <path d="M48 82 L48 30 Q57 27 66 26 L66 82 Z" fill={c.band} stroke={OL} strokeWidth="3" strokeLinejoin="round" />
        <path d="M134 82 L134 26 Q143 27 152 30 L152 82 Z" fill={c.band} stroke={OL} strokeWidth="3" strokeLinejoin="round" />
        <path d="M40 46 Q100 32 160 46" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
      <g style={{ transform: open ? "translateY(16px)" : "none", transition: `transform ${ease}` }}>
        <rect x="84" y="70" width="32" height="38" rx="8" fill={c.band} stroke={OL} strokeWidth="3.5" />
        <circle cx="100" cy="85" r="5" fill={OL} />
        <rect x="97.5" y="87" width="5" height="10" rx="2.5" fill={OL} />
      </g>
    </svg>
  );
}
