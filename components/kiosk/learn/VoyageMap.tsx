"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { Play, ChevronDown, Lock, Star, FastForward, RotateCcw, Compass, Target } from "lucide-react";
import { onColor } from "@/lib/kiosk/colors";
import { cn } from "@/lib/cn";
import { GRADES, type Lesson, type SubjectId } from "@/lib/learn/types";
import { COURSES, SUBJECT_LOOK, courseMap, gradeLabel, type MapLesson, type MapUnit } from "@/lib/learn/curriculum";
import { THEMES, type BoatLook } from "@/lib/learn/meta";
import { shakyCount } from "@/lib/learn/mastery";
import { SAY, welcomeTo } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { Chunk, LearnHead } from "./kit";
import { SideBoat } from "./KidBoat";
import { InstrumentPic } from "./music/kit/kit";

/** The picture for a Studio unlock on the map (a drum or instrument shows itself). */
const unlockPic = (key: string) => {
  const [kind, id] = key.split(":");
  return kind === "drum" || kind === "inst" ? id : kind === "groove" ? "drumkit" : kind === "tool" && id === "chords" ? "piano" : "notes";
};
import { Glyph, GlyphRow } from "./art/Glyph";
import type { KidLearnView } from "./learnData";

// A subject as a voyage: islands (worlds) of numbered levels — 1-1, 1-2, 1-3… — strung along a
// winding sea lane across a sea chart that looks like its island (palms and crabs in the
// shallows, icebergs in the fjords, a kraken in the deep). The child's own boat waits at the next
// level (and sails up to it after a win). Passed levels are gold with their stars, bosses are sea
// monsters, review levels are treasure maps, later islands stay locked until the one before is
// finished, and grown-up picks glow with a star.

const SPACING = 128;
const hash = (s: string, k: number) => {
  let h = 2166136261 ^ k;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};

export function VoyageMap({
  subject,
  view,
  reduced,
  look,
  sailFrom,
  onBack,
  onStart,
  onPractice,
}: {
  subject: SubjectId;
  view: KidLearnView;
  reduced: boolean;
  look: BoatLook;
  /** The level just passed — the boat sails from there to the next one. */
  sailFrom?: string | null;
  onBack: () => void;
  onStart: (l: Lesson) => void;
  onPractice: () => void;
}) {
  const { kid, profile, assignments } = view;
  const sl = SUBJECT_LOOK[subject];
  const assigned = new Set(assignments.map((a) => a.lesson_id));
  const best = (id: string) => (kid.lessons[id] ? kid.lessons[id].stars : null);
  const map = courseMap(subject, profile.grade, best, assigned);
  const [picked, setPicked] = useState<(MapLesson & { testOut?: boolean }) | null>(null);
  const [shake, setShake] = useState<{ id: string; n: number } | null>(null);
  const [showEarlier, setShowEarlier] = useState(false);
  const nextRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(900);
  const review = map.filter((u) => u.review);
  const ahead = map.filter((u) => !u.review);
  const passed = ahead.reduce((n, u) => n + u.lessons.filter((l) => l.state === "done").length, 0);
  const total = ahead.reduce((n, u) => n + u.lessons.length, 0);
  const stars = map.reduce((n, u) => n + u.stars, 0);
  const shaky = shakyCount(kid.skills, subject);
  const current = map.find((u) => u.lessons.some((l) => l.state === "next"));

  // The chart is as wide as the screen allows (the lane winds wider on a big wall).
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => setW(Math.max(340, Math.min(1080, el.clientWidth)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    nextRef.current?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    if (sailFrom) {
      const t = window.setTimeout(() => {
        sfx("whoosh");
        void say(SAY.sailOn);
      }, 450);
      return () => window.clearTimeout(t);
    }
    if (current) void say(welcomeTo(current.unit.theme));
    // Once when the map opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tapNode = (l: MapLesson, islandOpen: boolean) => {
    // A locked boss on an open island is a test-out: beat it to skip ahead.
    const testOut = l.state === "locked" && islandOpen && l.lesson.kind === "boss";
    if (l.state === "locked" && !testOut) {
      sfx("wrong");
      setShake((s) => ({ id: l.lesson.id, n: (s?.n ?? 0) + 1 }));
      void say(SAY.locked);
      return;
    }
    sfx("pick");
    setPicked({ ...l, testOut });
  };

  const section = (u: MapUnit, prevTitle: string | null) => {
    const th = THEMES[u.unit.theme];
    const amp = Math.min(W * 0.3, 320);
    const height = u.lessons.length * SPACING + 60;
    const pts = u.lessons.map((_, i) => [W / 2 + Math.sin(i * 0.95 + 0.4) * amp, i * SPACING + 74] as const);
    const seg = (i: number) => {
      const [x0, y0] = pts[i - 1];
      const [x, y] = pts[i];
      return `Q ${(x0 + x) / 2 + (i % 2 ? 50 : -50)} ${(y0 + y) / 2} ${x} ${y}`;
    };
    const d = pts.map(([x, y], i) => (i === 0 ? `M ${x} ${y}` : seg(i))).join(" ");
    const doneUpTo = u.lessons.reduce((k, l, i) => (l.state === "done" ? i : k), -1);
    const dDone = doneUpTo > 0 ? pts.slice(0, doneUpTo + 1).map(([x, y], i) => (i === 0 ? `M ${x} ${y}` : seg(i))).join(" ") : "";
    // Scenery: the island's things, scattered along the side of the chart away from the lane.
    const deco = Array.from({ length: Math.max(4, Math.round(u.lessons.length * 1.3)) }, (_, k) => {
      const y = 40 + ((k + 0.5) / Math.max(4, Math.round(u.lessons.length * 1.3))) * (height - 60);
      const laneX = W / 2 + Math.sin((y - 74) / SPACING * 0.95 + 0.4) * amp;
      const left = laneX > W / 2;
      const margin = Math.max(70, W / 2 - amp - 40);
      const x = left ? 20 + hash(u.unit.id, k) * Math.max(40, laneX - 140 - 20) : laneX + 120 + hash(u.unit.id, k) * Math.max(40, W - laneX - 160);
      return { e: th.deco[k % th.deco.length], x: Math.min(W - 70, Math.max(10, x)), y, s: 58 + hash(u.unit.id, k + 50) * 34, motion: k % 3, margin };
    });
    return (
      <section key={u.unit.id} className="vm-isle l-panel" data-locked={!u.unlocked || undefined} style={{ "--tone": th.sea[0] } as CSSProperties}>
        {/* The island: which one, what it's about, how far along. */}
        <div className="vm-isle__head">
          <span className={cn("vm-isle__mark", u.unlocked && "l-paper")} aria-hidden>
            {u.unlocked ? <GlyphRow s={u.unit.emoji} size={52} /> : <Lock className="h-8 w-8" strokeWidth={2.2} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="l-kicker vm-isle__kicker">
              Island {u.unit.n} · {th.name}
            </p>
            <p className="vm-isle__title">{u.unit.title}</p>
            <p className="vm-isle__blurb">{u.unlocked ? u.unit.blurb : `Finish ${prevTitle ?? "the island before"} to sail here`}</p>
          </div>
          <div className="vm-isle__side">
            <span className="vm-chip">{gradeLabel(u.unit.grade)}</span>
            <span className="vm-chip vm-chip--stars" role="img" aria-label={`${u.stars} of ${u.maxStars} stars`}>
              <Star className="h-4 w-4 fill-current" aria-hidden /> {u.stars}
              <i>/{u.maxStars}</i>
            </span>
          </div>
          {u.unlocked && (
            <span className="l-meter vm-isle__meter" style={{ "--tone": sl.to } as CSSProperties} aria-hidden>
              <span style={{ width: `${Math.max(1.5, (u.lessons.filter((l) => l.state === "done").length / Math.max(1, u.lessons.length)) * 100)}%` }} />
            </span>
          )}
        </div>
        {/* The lane, the scenery and the levels. */}
        <div className={cn("relative mx-auto mt-2", !u.unlocked && "opacity-60 saturate-50")} style={{ width: W, height }}>
          {deco.map((g, k) => (
            <span key={k} className={cn("vm-deco pointer-events-none absolute block", !reduced && (g.motion === 0 ? "l-bob" : g.motion === 1 ? "l-sway" : ""))} style={{ left: g.x, top: g.y - g.s / 2, animationDelay: `${k * 0.45}s` } as CSSProperties} aria-hidden>
              <Glyph e={g.e} size={g.s} />
            </span>
          ))}
          <svg className="pointer-events-none absolute inset-0" width={W} height={height} viewBox={`0 0 ${W} ${height}`} aria-hidden>
            {/* The sea lane: a soft band of lighter water, a dotted line down its middle, and
                gold where they've already sailed. */}
            <path d={d} fill="none" stroke="rgba(255,255,255,0.055)" strokeWidth="34" strokeLinecap="round" />
            <path d={d} fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 16" />
            {dDone && <path d={dDone} fill="none" stroke="var(--l-gold)" strokeWidth="5" strokeLinecap="round" opacity="0.95" style={{ filter: "drop-shadow(0 0 8px rgba(246,196,83,0.55))" }} />}
          </svg>
          {u.lessons.map((l, i) => {
            const [x, y] = pts[i];
            return <Node key={l.lesson.id} l={l} x={x} y={y} sl={sl} unitOpen={u.unlocked && !u.complete} look={look} reduced={reduced} sailIn={!!sailFrom} shakeN={shake?.id === l.lesson.id ? shake.n : 0} nodeRef={l.state === "next" ? nextRef : undefined} onTap={() => tapNode(l, u.unlocked && !u.complete)} />;
          })}
        </div>
      </section>
    );
  };
  const gradeName = GRADES.find((g) => g.id === profile.grade)?.label ?? gradeLabel(profile.grade);

  return (
    <div ref={wrapRef} className="vm" style={{ "--tone": sl.to } as CSSProperties}>
      {/* Header: back · the subject · how far · practice */}
      <LearnHead
        onBack={() => (sfx("tap"), onBack())}
        mark={<Glyph e={sl.island} size={38} />}
        tone={sl.to}
        title={COURSES[subject].title}
        sub={
          <>
            {passed} of {total} levels
            <span className="l-head__dot" aria-hidden />
            <span className="inline-flex items-center gap-1" role="img" aria-label={`${stars} stars`}>
              <Star className="h-4 w-4 fill-current text-[var(--l-gold)]" aria-hidden /> {stars}
            </span>
            <span className="l-head__dot" aria-hidden />
            {gradeName}
          </>
        }
        right={
          shaky >= 2 ? (
            <Chunk tone="teal" onClick={() => (sfx("pick"), void say(SAY.practiceCove), onPractice())} className="flex h-14 items-center gap-2 rounded-full px-5 font-display text-[18px] font-bold">
              <Target className="h-5 w-5" strokeWidth={2.4} /> Practice
            </Chunk>
          ) : null
        }
        sticky
      />

      {review.length > 0 && (
        <div className="mt-3">
          <button type="button" onClick={() => (sfx("tap"), setShowEarlier((s) => !s))} aria-expanded={showEarlier} className="vm-earlier">
            <Compass className="h-5 w-5 shrink-0 text-[var(--l-ink-2)]" strokeWidth={2.2} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-left">
              Earlier islands <i>· {review.length} to review any time</i>
            </span>
            <ChevronDown className={cn("h-5 w-5 shrink-0 text-[var(--l-ink-2)] transition-transform duration-500", showEarlier && "rotate-180")} strokeWidth={2.4} />
          </button>
          {showEarlier && review.map((u, k) => section(u, k ? review[k - 1].unit.title : null))}
        </div>
      )}
      {ahead.map((u, k) => section(u, k ? ahead[k - 1].unit.title : review[review.length - 1]?.unit.title ?? null))}

      {picked && <LevelSheet picked={picked} sl={sl} onClose={() => setPicked(null)} onStart={() => (sfx("pick"), onStart(picked.lesson))} />}
    </div>
  );
}

/** One level on the lane: gold when passed (with its stars), the subject's color when it's next
 *  (the boat waits beside it), frosted and locked when it isn't open yet. */
function Node({
  l,
  x,
  y,
  sl,
  unitOpen,
  look,
  reduced,
  sailIn,
  shakeN,
  nodeRef,
  onTap,
}: {
  l: MapLesson;
  x: number;
  y: number;
  sl: (typeof SUBJECT_LOOK)[SubjectId];
  unitOpen: boolean;
  look: BoatLook;
  reduced: boolean;
  sailIn: boolean;
  shakeN: number;
  nodeRef?: Ref<HTMLDivElement>;
  onTap: () => void;
}) {
  const isNext = l.state === "next";
  const done = l.state === "done";
  const locked = l.state === "locked";
  const boss = l.lesson.kind === "boss";
  const review = l.lesson.kind === "review";
  const size = boss ? 124 : isNext ? 108 : 96;
  const testOut = locked && boss && unitOpen;
  // What a buoy is made of: gold once it's passed, the subject's light when it's open, glass
  // while it's locked, violet for a boss.
  const kind = done ? "done" : locked && !testOut ? "locked" : boss ? "boss" : "open";
  const fill = kind === "done" ? "#f6c453" : kind === "locked" ? "#19293f" : kind === "boss" ? "#8f73f8" : sl.to;
  const ink = kind === "done" ? "#4a3200" : kind === "locked" ? "#7e91a8" : onColor(fill) === "#fff" || onColor(fill) === "#ffffff" ? "#ffffff" : "#0a1524";
  return (
    <div ref={nodeRef} className="absolute z-[1] flex flex-col items-center" style={{ left: x - size / 2, top: y - size / 2, width: size }}>
      {isNext && (
        <span className={cn("absolute -left-[116px] -top-7 z-[2]", !reduced && (sailIn ? "l-sail-in" : "l-sail"))}>
          <SideBoat look={look} size={108} bob={false} showTrail />
        </span>
      )}
      {isNext && (
        <span className={cn("vm-play l-paper", !reduced && "l-bob")} aria-hidden>
          <Play className="h-4 w-4 fill-current" />
          {l.played ? "Try again" : "Play"}
        </span>
      )}
      <button
        type="button"
        aria-label={`Level ${l.label}: ${l.lesson.title}${locked ? (testOut ? ", test out to skip ahead" : ", locked") : ""}`}
        onClick={onTap}
        className={cn("l-chunk vm-node", isNext && !reduced && "vm-node--next")}
        data-kind={kind}
        style={{ width: size, height: size, "--f": fill, "--e": "rgba(0,0,0,0.26)", color: ink } as CSSProperties}
      >
        {/* A ring inside the button, like a buoy. */}
        <span className="vm-node__ring" aria-hidden />
        <span key={shakeN} className={cn("relative flex flex-col items-center leading-none", shakeN > 0 && "l-shake")}>
          {locked && !testOut ? (
            <Lock className="h-7 w-7" strokeWidth={2.4} aria-hidden />
          ) : boss ? (
            <Glyph e="🐙" size={74} />
          ) : review ? (
            <Glyph e="🗺️" size={54} />
          ) : (
            <span className="font-display font-extrabold tabular-nums" style={{ fontSize: isNext ? 32 : 28 }}>
              {l.label}
            </span>
          )}
        </span>
        {/* Music: this level adds something to the Studio — show what. */}
        {!!l.lesson.unlocks?.length && !done && (
          <span className="l-paper absolute -left-2 -top-2 flex h-11 w-11 items-center justify-center rounded-full ring-2 ring-[var(--l-violet)]" aria-label="Unlocks something for your Studio">
            <InstrumentPic id={unlockPic(l.lesson.unlocks[0])} size={32} />
          </span>
        )}
        {l.assigned && !done && (
          <span className="vm-badge vm-badge--pick" aria-label="A grown-up picked this">
            <Star className="h-5 w-5 fill-current" aria-hidden />
          </span>
        )}
        {l.played && !done && !locked && (
          <span className="vm-badge vm-badge--again" aria-label="Played before">
            <RotateCcw className="h-4 w-4" strokeWidth={2.8} aria-hidden />
          </span>
        )}
        {testOut && (
          <span className="vm-badge vm-badge--skip">
            <FastForward className="h-4 w-4 fill-current" aria-hidden /> Skip
          </span>
        )}
      </button>
      {done ? (
        <span className="vm-stars" role="img" aria-label={`${l.stars} of 3 stars`}>
          {[0, 1, 2].map((k) => (
            <Star key={k} className={cn(k === 1 ? "h-[22px] w-[22px]" : "h-[18px] w-[18px]", k < l.stars ? "fill-current text-[var(--l-gold)]" : "text-white/20")} strokeWidth={2.2} aria-hidden />
          ))}
        </span>
      ) : (
        (boss || review) && <span className="vm-tag">{boss ? `Boss ${l.label}` : l.label}</span>
      )}
    </div>
  );
}

/** The card that opens when a level is tapped. */
function LevelSheet({ picked, sl, onClose, onStart }: { picked: MapLesson & { testOut?: boolean }; sl: (typeof SUBJECT_LOOK)[SubjectId]; onClose: () => void; onStart: () => void }) {
  const l = picked.lesson;
  return (
    <div className="vm-sheet" onClick={onClose}>
      <div className="l-panel vm-sheet__card l-rise" style={{ "--tone": sl.to } as CSSProperties} onClick={(e) => e.stopPropagation()}>
        <span className="vm-sheet__art l-paper" aria-hidden>
          <GlyphRow s={l.emoji} size={62} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="l-kicker" style={{ color: `color-mix(in srgb, ${sl.to} 72%, #ffffff)` }}>
            Level {picked.label}
            {l.kind === "boss" ? " · Boss" : l.kind === "review" ? " · Treasure review" : ""}
          </p>
          <p className="vm-sheet__title">{l.title}</p>
          {picked.state === "done" ? (
            <span className="mt-1.5 flex items-center gap-1" role="img" aria-label={`${picked.stars} of 3 stars`}>
              {[0, 1, 2].map((k) => (
                <Star key={k} className={cn("h-6 w-6", k < picked.stars ? "fill-current text-[var(--l-gold)]" : "text-white/20")} strokeWidth={2.2} aria-hidden />
              ))}
            </span>
          ) : picked.testOut ? (
            <p className="vm-sheet__sub">
              <FastForward className="h-5 w-5 shrink-0" aria-hidden /> Already know this island? Beat the boss to skip ahead.
            </p>
          ) : (
            <p className="vm-sheet__sub">
              <Target className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden /> {l.activities.length} challenges
            </p>
          )}
        </div>
        <Chunk tone="green" onClick={onStart} className="flex h-[72px] shrink-0 items-center gap-2.5 rounded-full px-9 font-display text-[24px] font-extrabold">
          <Play className="h-7 w-7 fill-current" /> {picked.state === "done" ? "Again" : picked.testOut ? "Test out" : "Go"}
        </Chunk>
      </div>
    </div>
  );
}
