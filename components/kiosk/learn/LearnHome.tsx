"use client";

import { Glyph, GlyphRow } from "./art/Glyph";
import { useEffect, type ReactNode } from "react";
import { Check, Compass, Flame, Moon, Play, Sprout, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Lesson, SubjectId } from "@/lib/learn/types";
import { COURSES, SUBJECT_LOOK, boostSkills, courseMap, lessonById, levelLabel, nextLessonFor } from "@/lib/learn/curriculum";
import type { BoatLook } from "@/lib/learn/meta";
import type { Creature } from "@/lib/learn/reef";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { playHarborVoice } from "@/lib/kiosk/voice";
import { Chunk, Ring, ShellIcon } from "./kit";
import { SideBoat } from "./KidBoat";
import { Afloat, AtSea } from "./boat/AtSea";
import { practiceMission, type KidLearnView } from "./learnData";
import { CreatureView } from "./tank/CreatureView";
import { DECOR_ART, artUrl, eggArt } from "./tank/art";
import { InstrumentPic } from "./music/kit/kit";

// The Learn home, top to bottom, and it fits one screen:
//   1. The ONE next thing (a grown-up's pick, else simply what's next) with one big way in,
//      beside the child's own boat and today at a glance (shells, days in a row, level, goal).
//   2. The islands: one per subject, saying which island of its voyage they're on and how far
//      along it, plus Brain Boost (a mixed review of what's due).
//   3. Places: the daily chest, My Aquarium, Treasures, the Arcade, the Studio, the Shipyard.
// Built from the Learn system's materials (app/globals.css): glass panels on the water, a
// subject's hue as light, paper only for the picture a child is about to learn from.

const nowMs = () => Date.now();

export function LearnHome({
  name,
  view,
  reduced,
  look,
  eggs = 0,
  snack = false,
  buddy,
  onStart,
  onOpenSubject,
  onOpenAquarium,
  onOpenTreasures,
  onOpenShop,
  onOpenGym,
  onOpenStudio,
  onOpenChest,
  onPractice,
  onBoost,
  greet = true,
  onGreeted,
  funPaused = false,
  funNote,
}: {
  name: string;
  view: KidLearnView;
  reduced: boolean;
  look: BoatLook;
  /** Eggs in the aquarium nest, waiting to hatch. */
  eggs?: number;
  /** A friend in the aquarium hasn't had a treat today (and there's food). */
  snack?: boolean;
  buddy?: Creature | null;
  onStart: (lesson: Lesson) => void;
  onOpenSubject: (s: SubjectId) => void;
  onOpenAquarium: () => void;
  onOpenTreasures: () => void;
  onOpenShop: () => void;
  onOpenGym: () => void;
  /** Grounded, or a house mode that rests games: the Arcade rests (and says so). */
  funPaused?: boolean;
  funNote?: string;
  /** Music: the Studio (shown when Music is on). */
  onOpenStudio?: () => void;
  onOpenChest: () => void;
  onPractice: (s: SubjectId) => void;
  onBoost: () => void;
  /** Say hello (once per visit to Learn — not every time a level ends). */
  greet?: boolean;
  onGreeted?: () => void;
}) {
  const { kid, profile, assignments, todayKey, left } = view;
  const best = (id: string) => (kid.lessons[id] ? kid.lessons[id].stars : null);
  const passed = (id: string) => (kid.lessons[id]?.stars ?? 0) >= 1;
  const assignedIds = assignments.map((a) => a.lesson_id);
  const missionAssigned = assignments.map((a) => lessonById(a.lesson_id)).find((l): l is Lesson => !!l && !passed(l.id)) ?? null;
  const practiceAssigned = assignments.find((a) => practiceMission(a.lesson_id));
  const upNext = profile.subjects.map((s) => nextLessonFor(s, profile.grade, best, assignedIds)).find(Boolean) ?? null;
  const mission = missionAssigned ?? (practiceAssigned ? null : upNext);
  const assignment = missionAssigned ? assignments.find((a) => a.lesson_id === missionAssigned.id) : null;
  const practiceSubject = !missionAssigned && practiceAssigned ? practiceMission(practiceAssigned.lesson_id) : null;
  const goalPct = kid.todayCount / profile.daily_goal;
  const chestReady = kid.dailyChest !== todayKey;
  const due = boostSkills(profile.subjects, kid.skills, nowMs()).length;
  const limitHit = left === 0;
  const studio = profile.subjects.includes("music");

  useEffect(() => {
    if (!greet) return;
    // A hello in the Harbor voice (names aren't pre-recorded, so this one goes through the
    // wall's regular voice), then today's news.
    const t = window.setTimeout(() => {
      playHarborVoice(`Hi ${name}!`);
      onGreeted?.();
      if (limitHit) window.setTimeout(() => void say(SAY.dailyLimit), 1300);
      else if (chestReady) window.setTimeout(() => void say(SAY.dailyChest), 1300);
      else if (assignment) window.setTimeout(() => void say(SAY.mission), 1300);
    }, 450);
    return () => window.clearTimeout(t);
    // Greets once when Learn opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Where each subject stands: the island they're on, and how far along it.
  const subjects = profile.subjects.map((s) => {
    const map = courseMap(s, profile.grade, best, new Set(assignedIds));
    const here = map.find((u) => u.lessons.some((l) => l.state === "next")) ?? map[map.length - 1];
    return { s, here, done: here ? here.lessons.filter((l) => l.state === "done").length : 0, total: here ? here.lessons.length : 0 };
  });
  const islandOf = (l: Lesson) => {
    const u = subjects.find((x) => x.s === l.subject)?.here;
    return u && u.lessons.some((x) => x.lesson.id === l.id) ? `Island ${u.unit.n} · ${u.unit.title}` : COURSES[l.subject].tagline;
  };
  const cells = subjects.length + 1; // every subject, and Brain Boost
  const cols = cells <= 4 ? cells : cells <= 6 ? 3 : 4;
  const others = assignments.map((a) => lessonById(a.lesson_id)).filter((l): l is Lesson => !!l && l.id !== mission?.id && !passed(l.id)).slice(0, 4);

  return (
    <div className="lh" data-rows={Math.ceil(cells / cols)}>
      <div className="lh__top">
        {/* ── The one next thing ── */}
        {limitHit ? (
          <div className="l-panel lh-hero l-rise" style={{ "--tone": "var(--l-violet)" } as React.CSSProperties}>
            <span className="lh-hero__art lh-hero__art--quiet" aria-hidden>
              <Moon className="h-14 w-14" strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="l-kicker">Done for today</span>
              <span className="lh-hero__title">That&rsquo;s all the learning for today</span>
              <span className="lh-hero__sub">New levels open tomorrow. Your aquarium, your treasures and the shipyard are still open.</span>
            </span>
          </div>
        ) : mission ? (
          <Hero
            subject={mission.subject}
            art={<GlyphRow s={mission.emoji} size={78} />}
            label={levelLabel(mission)}
            kicker={assignment ? "Your mission" : "Up next"}
            starred={!!assignment}
            title={mission.title}
            sub={assignment?.note ? `“${assignment.note}”` : assignment ? "A grown-up picked this for you" : islandOf(mission)}
            reduced={reduced}
            onClick={() => (sfx("pick"), onStart(mission))}
          />
        ) : practiceSubject && practiceAssigned ? (
          <Hero
            subject={practiceSubject}
            art={<Glyph e="🏝️" size={84} />}
            kicker="Your mission"
            starred
            title="Practice Cove"
            sub={practiceAssigned.note ? `“${practiceAssigned.note}”` : "Practice the tricky ones. A grown-up picked this."}
            reduced={reduced}
            onClick={() => (sfx("pick"), void say(SAY.practiceCove), onPractice(practiceSubject))}
          />
        ) : (
          <div className="l-panel lh-hero l-rise">
            <span className="lh-hero__art lh-hero__art--quiet" aria-hidden>
              <Compass className="h-14 w-14" strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="l-kicker">All caught up</span>
              <span className="lh-hero__title">Pick an island</span>
              <span className="lh-hero__sub">Every level you&rsquo;ve opened is finished. Any island below is yours to sail again.</span>
            </span>
          </div>
        )}

        {/* ── The captain: their boat, and today at a glance ── */}
        <div className="l-panel lh-cap l-rise" style={{ animationDelay: "70ms" }}>
          <button type="button" onClick={() => (sfx("pick"), void say(SAY.shop), onOpenShop())} aria-label="Change your boat" className="lh-cap__sea">
            <AtSea small>
              <Afloat size={148} x={43}>
                <SideBoat look={look} size={148} bob={!reduced} night awake showTrail still={reduced} />
              </Afloat>
            </AtSea>
            {buddy && (
              <span className="lh-cap__buddy" aria-label={`Your buddy ${buddy.name}`}>
                <CreatureView id={buddy.id} size={58} animate={!reduced} />
              </span>
            )}
            <span className="lh-cap__name">{look.name ? `The ${look.name}` : `${name}’s boat`}</span>
          </button>
          <div className="lh-cap__stats">
            <Stat label={`${kid.shells} shells`} word="shells">
              <ShellIcon size={26} />
              <b>{kid.shells}</b>
            </Stat>
            <Stat label={`${kid.streak} day streak`} word={kid.streak === 1 ? "day" : "days"}>
              <Flame className={cn("h-[26px] w-[26px]", kid.streak > 0 ? "fill-current text-[var(--l-orange-ink)]" : "text-[var(--l-ink-3)]")} strokeWidth={2} aria-hidden />
              <b>{kid.streak}</b>
            </Stat>
            <Stat label={`Level ${kid.level}, ${kid.xpInLevel} of ${kid.xpPerLevel}`} word="level">
              <Ring value={kid.xpInLevel / kid.xpPerLevel} size={30} stroke={4.5} color="var(--l-violet)" track="rgba(255,255,255,0.12)" />
              <b>{kid.level}</b>
            </Stat>
            <Stat label={`${kid.todayCount} of ${profile.daily_goal} levels today`} word="today">
              <Ring value={Math.min(1, goalPct)} size={30} stroke={4.5} color="var(--l-green)" track="rgba(255,255,255,0.12)">
                {goalPct >= 1 && <Check className="h-4 w-4 text-[var(--l-green)]" strokeWidth={3.4} aria-hidden />}
              </Ring>
              <b>
                {Math.min(kid.todayCount, profile.daily_goal)}
                <i>/{profile.daily_goal}</i>
              </b>
            </Stat>
          </div>
        </div>
      </div>

      {/* More from a grown-up, when there's more than the one above. */}
      {others.length > 0 && !limitHit && (
        <div className="lh-more l-rise" style={{ animationDelay: "110ms" }}>
          <span className="l-kicker shrink-0">Also picked for you</span>
          {others.map((l) => (
            <Chunk key={l.id} tone="glass" onClick={() => (sfx("pick"), onStart(l))} className="flex h-12 min-w-0 items-center gap-2 rounded-full px-4 font-display text-[16px] font-bold">
              <GlyphRow s={l.emoji} size={26} />
              <span className="truncate">
                {levelLabel(l)} {l.title}
              </span>
            </Chunk>
          ))}
        </div>
      )}

      {funPaused && (
        <div className="lh-note l-panel l-rise" data-flat role="status">
          {funNote ? <Moon className="h-7 w-7 shrink-0 text-[var(--l-ink-2)]" strokeWidth={2} aria-hidden /> : <Sprout className="h-7 w-7 shrink-0 text-[var(--l-gold)]" strokeWidth={2} aria-hidden />}
          <p>
            <b>{funNote ?? "The Arcade and free sailing are resting while you’re grounded."}</b> {funNote ? "Lessons are open." : "Lessons are open. Every one you finish shows you’re ready."}
          </p>
        </div>
      )}

      {/* ── The islands: one for each subject, and the review of what's due ── */}
      <section className="lh__subjects" style={{ "--cols": cols } as React.CSSProperties} aria-label="Islands">
        {subjects.map(({ s, here, done, total }, i) => {
          const sl = SUBJECT_LOOK[s];
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                sfx("pick");
                void say(SAY[s]);
                onOpenSubject(s);
              }}
              className="l-panel lh-subj l-rise"
              style={{ "--tone": sl.to, animationDelay: `${150 + i * 45}ms` } as React.CSSProperties}
              aria-label={`${COURSES[s].title}. ${here ? `Island ${here.unit.n}, ${here.unit.title}. ${done} of ${total} levels.` : ""}`}
            >
              <span className="lh-subj__mark" aria-hidden>
                <Glyph e={sl.island} size={40} />
              </span>
              <span className="min-w-0 flex-1" aria-hidden>
                <span className="lh-subj__title">{COURSES[s].title}</span>
                <span className="lh-subj__sub">{here ? here.unit.title : COURSES[s].tagline}</span>
              </span>
              <span className="lh-subj__meter" aria-hidden>
                {here && <span className="lh-subj__isle">Island {here.unit.n}</span>}
                <span className="l-meter">
                  <span style={{ width: `${total ? Math.max(3, (done / total) * 100) : 0}%` }} />
                </span>
                <b>
                  {done}
                  <i>/{total}</i>
                </b>
              </span>
            </button>
          );
        })}
        <button
          type="button"
          disabled={due < 3 || limitHit}
          onClick={() => (sfx("pick"), onBoost())}
          className="l-panel lh-subj l-rise"
          style={{ "--tone": "var(--l-gold)", animationDelay: `${150 + subjects.length * 45}ms` } as React.CSSProperties}
          aria-label={`Brain Boost. ${due >= 3 ? `${due} things to refresh` : "Everything is fresh"}`}
        >
          <span className="lh-subj__mark" aria-hidden>
            <Glyph e="⚡" size={38} />
          </span>
          <span className="min-w-0 flex-1" aria-hidden>
            <span className="lh-subj__title">Brain Boost</span>
            <span className="lh-subj__sub">{due >= 3 ? "A quick mix to keep it fresh" : "Everything is fresh"}</span>
          </span>
          <span className="lh-subj__meter" aria-hidden>
            <span className="lh-subj__due">{due >= 3 ? `${due} to refresh` : "All fresh"}</span>
          </span>
        </button>
      </section>

      {/* ── Places: what their shells and stickers are for ── */}
      <nav className="lh__dock" style={{ "--n": studio && onOpenStudio ? 6 : 5 } as React.CSSProperties} aria-label="Places">
        <Place title={chestReady ? "Daily chest" : "Chest opened"} sub={chestReady ? "Tap to open" : "Back tomorrow"} lit={chestReady} stir={chestReady && !reduced} onClick={() => (sfx("pick"), onOpenChest())} i={0}>
          <Glyph e="🎁" size={44} />
        </Place>
        <Place
          title="Aquarium"
          sub={eggs ? `${eggs} egg${eggs === 1 ? "" : "s"} to hatch` : snack ? "Snack time" : kid.hatched.length ? `${kid.hatched.length} friend${kid.hatched.length === 1 ? "" : "s"}` : "Get an egg"}
          lit={eggs > 0}
          stir={eggs > 0 && !reduced}
          badge={eggs || undefined}
          onClick={() => (sfx("pick"), onOpenAquarium())}
          i={1}
        >
          {eggs || !buddy ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={artUrl(eggArt(eggs ? "golden" : "sea"))} alt="" width={34} height={43} className="max-w-none" />
          ) : (
            <CreatureView id={buddy.id} size={52} animate={!reduced} />
          )}
        </Place>
        <Place title="Treasures" sub="Stickers and more" onClick={() => (sfx("pick"), onOpenTreasures())} i={2}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={artUrl(DECOR_ART.chest)} alt="" width={50} height={42} className="max-w-none" />
        </Place>
        <Place title="Arcade" sub={funPaused ? "Resting today" : "Games for your brain"} disabled={funPaused} onClick={() => (sfx("pick"), onOpenGym())} i={3}>
          <Glyph e="🕹️" size={44} />
        </Place>
        {studio && onOpenStudio && (
          <Place title="Studio" sub={kid.songs.length ? `${kid.songs.length} song${kid.songs.length === 1 ? "" : "s"}` : "Make a song"} onClick={() => (sfx("pick"), void say(SAY.studioHello), onOpenStudio())} i={4}>
            <InstrumentPic id="notes" size={48} />
          </Place>
        )}
        <Place title="Shipyard" sub="Build your boat" onClick={() => (sfx("pick"), void say(SAY.shop), onOpenShop())} i={5}>
          <Glyph e="⛵" size={46} />
        </Place>
      </nav>
    </div>
  );
}

/** The one next thing: the level's picture, what it is, and one big way in. It wears its
 *  subject's hue as light. */
function Hero({ subject, art, label, kicker, starred, title, sub, reduced, onClick }: { subject: SubjectId; art: ReactNode; label?: string; kicker: string; starred?: boolean; title: string; sub?: string | null; reduced: boolean; onClick: () => void }) {
  const sl = SUBJECT_LOOK[subject];
  return (
    <button type="button" onClick={onClick} className="l-panel lh-hero l-rise" style={{ "--tone": sl.to } as React.CSSProperties} aria-label={`${kicker}: ${title}. ${COURSES[subject].title}${label ? `, level ${label}` : ""}. Play.`}>
      <span className="lh-hero__art l-paper" aria-hidden>
        {art}
        {label && <span className="lh-hero__level">{label}</span>}
      </span>
      <span className="min-w-0 flex-1" aria-hidden>
        <span className="l-kicker lh-hero__kicker">
          {starred && <Star className="h-4 w-4 fill-current text-[var(--l-gold)]" />}
          {kicker} · {COURSES[subject].title}
        </span>
        <span className="lh-hero__title">{title}</span>
        {sub && <span className="lh-hero__sub">{sub}</span>}
      </span>
      <span className={cn("lh-hero__play", !reduced && "l-pulse")} aria-hidden>
        <Play className="h-10 w-10 translate-x-[3px] fill-current" />
      </span>
    </button>
  );
}

/** One number about today, with the word for it under the number. */
function Stat({ label, word, children }: { label: string; word: string; children: React.ReactNode }) {
  return (
    <div role="img" aria-label={label} className="lh-stat">
      <span className="lh-stat__top">{children}</span>
      <small>{word}</small>
    </div>
  );
}

/** A place to go: its picture, its name, one line. Something waiting there lights it. */
function Place({ title, sub, onClick, lit, stir, disabled, badge, i, children }: { title: string; sub: string; onClick: () => void; lit?: boolean; stir?: boolean; disabled?: boolean; badge?: number; i: number; children: ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="l-panel lh-place l-rise" data-flat data-lit={lit || undefined} style={{ animationDelay: `${330 + i * 40}ms` }} aria-label={`${title}. ${sub}`}>
      {badge ? <span className="lh-place__badge">{badge}</span> : null}
      <span className={cn("lh-place__pic", stir && "l-chest")} aria-hidden>
        {children}
      </span>
      <span className="min-w-0" aria-hidden>
        <span className="lh-place__title">{title}</span>
        <span className="lh-place__sub">{sub}</span>
      </span>
    </button>
  );
}
