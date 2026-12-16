"use client";

import { LessonDone, type DoneInfo } from "@/components/kiosk/learn/LessonDone";
import { lessonById, COURSES } from "@/lib/learn/curriculum";
import { SETS, STICKERS } from "@/lib/learn/stickers";
import { BADGES } from "@/lib/learn/badges";
import { CREATURES } from "@/lib/learn/reef";
import { HEROES } from "@/lib/learn/heroes";
import { DEFAULT_LOOK } from "@/lib/learn/meta";

// Development-only: the finish screen with made-up results (/dev/learn?done=3 · done=1 · done=0
// for "so close"), so it can be checked without playing a whole level. `&more=1` is the fullest it
// can get: a level up, a set and an island finished, an egg, badges and the buddy; `&more=studio` a
// music level that opened something in the Studio.
export function DonePreview({ stars, more }: { stars: number; more?: string }) {
  const full = more === "1" && stars > 0;
  const lesson = lessonById(more === "studio" ? "mus.beat.3" : "read.pa.2") ?? (more === "studio" ? COURSES.music : COURSES.reading).units[0].lessons[0];
  const sticker = STICKERS.find((s) => s.rarity === "epic") ?? STICKERS[0];
  const info: DoneInfo = {
    passed: stars > 0,
    stars,
    correct: stars ? 6 : 3,
    total: 7,
    label: "1-2",
    shells: stars ? 18 + stars * 4 : 6,
    chest: stars >= 3 ? "gold" : stars === 2 ? "silver" : stars ? "wood" : null,
    sticker: stars ? sticker : null,
    shiny: stars >= 3,
    newSticker: true,
    xpBefore: full ? 140 : 110,
    xpGain: stars * 10,
    goal: { before: full ? 1 : 0, after: full ? 2 : 1, target: 2 },
    streak: { before: 2, after: 3 },
    wallStars: stars ? 1 : 0,
    setDone: full ? SETS[0] : null,
    worldDone: full ? COURSES.reading.units[1] : null,
    nextWorld: full ? COURSES.reading.units[2] : null,
    canPractice: true,
    card: stars >= 2 && HEROES[0] ? { hero: HEROES[0], holo: stars >= 3, upgrade: false } : null,
    eggs: full ? [{ id: "x", tier: "rare", why: "For finishing an island" }] : [],
    badges: full ? BADGES.slice(0, 2) : [],
    challenge: stars ? "Find three things at home that rhyme with cat." : null,
    buddy: full ? { creature: CREATURES[1], grew: "a big fish" } : null,
    unlocked: more === "studio" && stars ? ["drum:snare", "drum:hat", "note:la", "inst:piano"] : undefined,
  };
  return (
    <div className="learn-root relative min-h-dvh">
      <LessonDone lesson={lesson} info={info} accent="#4AA8F0" look={DEFAULT_LOOK} reduced={false} next={lessonById("read.pa.3") ?? null} onNext={() => {}} onRetry={() => {}} onPractice={() => {}} onHome={() => {}} onHatch={() => {}} onStudio={() => {}} />
    </div>
  );
}
