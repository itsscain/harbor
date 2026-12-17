"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { FastForward, Lock, Play, RotateCcw, Sailboat, Star, Target, X } from "lucide-react";
import { onColor } from "@/lib/kiosk/colors";
import { cn } from "@/lib/cn";
import { boatFor, chartFor, groundPath, laneOf, leastHeight, lengthOf, pathOf, sceneFor, type Chart } from "@/lib/learn/chart";
import { GRADES, type Lesson, type SubjectId } from "@/lib/learn/types";
import { COURSES, SUBJECT_LOOK, courseMap, gradeLabel, type MapLesson, type MapUnit } from "@/lib/learn/curriculum";
import { THEMES, type BoatLook } from "@/lib/learn/meta";
import { shakyCount } from "@/lib/learn/mastery";
import { SAY, welcomeTo } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { Glyph, GlyphRow } from "./art/Glyph";
import { Chunk, LearnHead } from "./kit";
import { SideBoat } from "./KidBoat";
import { InstrumentPic } from "./music/kit/kit";
import type { KidLearnView } from "./learnData";

// A subject as a voyage, one island at a time. The island is a sea chart that fits the screen: its
// levels (11-1, 11-2…) are buoys on a lane that sails around the island's land, and the child's own
// boat waits on the lane at the next one (after a win it sails there). Underneath is the whole
// voyage as a strip of islands: the ones behind with their stars, the ones ahead still locked; any
// of them opens its chart. Passed levels are gold, a boss is a sea monster, a review is a treasure
// map, and a level a grown-up picked carries a star. Where everything sits: lib/learn/chart.ts.

/** The top of a chart belongs to the island's name. */
const HEAD = 106;

/** The picture for a Studio unlock on the map (a drum or instrument shows itself). */
const unlockPic = (key: string) => {
  const [kind, id] = key.split(":");
  return kind === "drum" || kind === "inst" ? id : kind === "groove" ? "drumkit" : kind === "tool" && id === "chords" ? "piano" : "notes";
};

type Pick = MapLesson & { testOut?: boolean };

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
  /** The level just passed: the boat sails from there to the next one. */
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
  // Where the boat is: the island with the next level (the last one, when the whole voyage is done).
  const here = map.find((u) => u.lessons.some((l) => l.state === "next")) ?? map[map.length - 1];
  const [open, setOpen] = useState(here.unit.id);
  const at = Math.max(0, map.findIndex((u) => u.unit.id === open));
  const isle = map[at];
  const [picked, setPicked] = useState<Pick | null>(null);
  const [shake, setShake] = useState<{ id: string; n: number } | null>(null);
  const ahead = map.filter((u) => !u.review);
  const passed = ahead.reduce((n, u) => n + u.lessons.filter((l) => l.state === "done").length, 0);
  const total = ahead.reduce((n, u) => n + u.lessons.length, 0);
  const stars = map.reduce((n, u) => n + u.stars, 0);
  const shaky = shakyCount(kid.skills, subject);

  useEffect(() => {
    if (sailFrom) {
      const t = window.setTimeout(() => {
        sfx("whoosh");
        void say(SAY.sailOn);
      }, 450);
      return () => window.clearTimeout(t);
    }
    void say(welcomeTo(here.unit.theme));
    // Once when the map opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visit = (u: MapUnit) => {
    if (u.unit.id === open) return;
    sfx("tap");
    setOpen(u.unit.id);
    void say(u.unlocked ? welcomeTo(u.unit.theme) : SAY.locked);
  };

  const tapLevel = (l: MapLesson, islandOpen: boolean) => {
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

  return (
    <div className="vm" style={{ "--tone": sl.to } as CSSProperties}>
      {/* Back · the subject · how far · practice */}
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
            {GRADES.find((g) => g.id === profile.grade)?.label ?? gradeLabel(profile.grade)}
          </>
        }
        right={
          shaky >= 2 ? (
            <Chunk tone="teal" onClick={() => (sfx("pick"), void say(SAY.practiceCove), onPractice())} aria-label="Practice" className="vm-practice flex h-14 items-center gap-2 rounded-full px-5 font-display text-[18px] font-bold">
              <Target className="h-5 w-5" strokeWidth={2.4} aria-hidden /> <span>Practice</span>
            </Chunk>
          ) : null
        }
      />

      <IsleChart
        key={isle.unit.id}
        u={isle}
        before={map[at - 1]?.unit.title ?? null}
        tone={sl.to}
        look={look}
        reduced={reduced}
        sailIn={!!sailFrom && isle === here}
        shake={shake}
        onTap={(l) => tapLevel(l, isle.unlocked && !isle.complete)}
        onHome={isle === here ? null : () => visit(here)}
      />
      <Voyage map={map} open={open} here={here.unit.id} reduced={reduced} onVisit={visit} />

      {picked && <LevelSheet picked={picked} tone={sl.to} onClose={() => setPicked(null)} onStart={() => (sfx("pick"), onStart(picked.lesson))} />}
    </div>
  );
}

// ── One island ───────────────────────────────────────────────────────────────────────────────
function IsleChart({
  u,
  before,
  tone,
  look,
  reduced,
  sailIn,
  shake,
  onTap,
  onHome,
}: {
  u: MapUnit;
  before: string | null;
  tone: string;
  look: BoatLook;
  reduced: boolean;
  sailIn: boolean;
  shake: { id: string; n: number } | null;
  onTap: (l: MapLesson) => void;
  /** Back to the island the boat is at (null when this is it). */
  onHome: (() => void) | null;
}) {
  const theme = THEMES[u.unit.theme];
  const n = u.lessons.length;
  const box = useRef<HTMLElement>(null);
  const [dim, setDim] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setDim((d) => (d?.w === el.clientWidth && d.h === el.clientHeight ? d : { w: el.clientWidth, h: el.clientHeight }));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const chart = useMemo(() => (dim ? chartFor(n, dim.w, dim.h, HEAD) : null), [dim, n]);

  return (
    <section ref={box} className="vm-isle l-panel" data-locked={!u.unlocked || undefined} style={{ "--tone": theme.sea, "--least": `${dim ? leastHeight(n, dim.w, HEAD) : 420}px` } as CSSProperties}>
      {chart && (
        <>
          <Sea chart={chart} u={u} reduced={reduced} sailIn={sailIn} look={look} />
          {u.lessons.map((l, i) => (
            <Level key={l.lesson.id} l={l} x={chart.stops[i].x} y={chart.stops[i].y} base={chart.size} tone={tone} canSkip={u.unlocked && !u.complete} reduced={reduced} shakeN={shake?.id === l.lesson.id ? shake.n : 0} onTap={() => onTap(l)} />
          ))}
        </>
      )}
      <div className="vm-isle__head">
        <span className={cn("vm-isle__mark", u.unlocked && "l-paper")} aria-hidden>
          {u.unlocked ? <GlyphRow s={u.unit.emoji} size={44} /> : <Lock className="h-7 w-7" strokeWidth={2.2} />}
        </span>
        <p className="l-kicker vm-isle__kicker">
          Island {u.unit.n} · {theme.name}
        </p>
        <h2 className="vm-isle__title">{u.unit.title}</h2>
        <p className="vm-isle__blurb">{u.unlocked ? u.unit.blurb : `Finish ${before ?? "the island before"} to sail here.`}</p>
        <div className="vm-isle__side">
          {onHome && (
            <button type="button" onClick={onHome} className="vm-home">
              <Sailboat className="h-5 w-5" strokeWidth={2.3} aria-hidden /> My boat
            </button>
          )}
          <span className="vm-chip">{GRADES.find((g) => g.id === u.unit.grade)?.label ?? gradeLabel(u.unit.grade)}</span>
          <span className="vm-chip vm-chip--stars" role="img" aria-label={`${u.stars} of ${u.maxStars} stars`}>
            <Star className="h-4 w-4 fill-current" aria-hidden /> {u.stars}
            <i>/{u.maxStars}</i>
          </span>
        </div>
      </div>
    </section>
  );
}

/** The water, the land with what stands on it, the lane (gold as far as they've sailed) and the boat. */
function Sea({ chart, u, look, reduced, sailIn }: { chart: Chart; u: MapUnit; look: BoatLook; reduced: boolean; sailIn: boolean }) {
  const theme = THEMES[u.unit.theme];
  const key = u.unit.id;
  const scene = useMemo(() => sceneFor(chart, theme, key), [chart, theme, key]);
  const { w, h, lane, stops, size } = chart;
  const last = u.lessons.reduce((k, l, i) => (l.state === "done" ? i : k), -1);
  const next = u.lessons.findIndex((l) => l.state === "next");
  // The boat rests on the lane just short of its level, and is as big as the levels are.
  const { boat, short } = boatFor(size);
  const wake = next >= 0 ? Math.max(0, Math.round(lengthOf(lane[next]) - short)) : 0;
  const [top, shore, edge] = theme.ground;
  const id = `vm${key.replace(/[^a-z0-9]/gi, "")}`;
  const isles = [...new Set(scene.ground.map((g) => g.isle))];
  return (
    <div className="vm-sea" aria-hidden>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <defs>
          {isles.map((k) => {
            const mine = scene.ground.filter((g) => g.isle === k);
            return (
              <linearGradient key={k} id={`${id}g${k}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={Math.min(...mine.map((g) => g.y - g.ry))} y2={Math.max(...mine.map((g) => g.y + g.ry))}>
                <stop offset="0" stopColor={shore} />
                <stop offset="0.5" stopColor={top} />
                <stop offset="1" stopColor={top} />
              </linearGradient>
            );
          })}
        </defs>
        <g className="vm-land">
          {/* Shoals: the water gets lighter toward the land. */}
          <g fill={theme.sea} opacity="0.1">
            {scene.ground.map((g, i) => (
              <path key={i} d={groundPath(g, key, 36)} />
            ))}
          </g>
          <g fill={theme.sea} opacity="0.17">
            {scene.ground.map((g, i) => (
              <path key={i} d={groundPath(g, key, 17)} />
            ))}
          </g>
          {scene.waves.map((p, i) => (
            <path key={i} d={`M${p.x - 13} ${p.y}q6.5 -6 13 0t13 0`} fill="none" stroke="#fff" strokeOpacity="0.1" strokeWidth="2.6" strokeLinecap="round" />
          ))}
          <g fill={edge}>
            {scene.ground.map((g, i) => (
              <path key={i} d={groundPath(g, key, 0, 8)} />
            ))}
          </g>
          <g fill={shore}>
            {scene.ground.map((g, i) => (
              <path key={i} d={groundPath(g, key)} />
            ))}
          </g>
          {scene.ground.map((g, i) => (
            <path key={i} d={groundPath(g, key, -4, 0.5)} fill={`url(#${id}g${g.isle})`} />
          ))}
          {scene.things.map((t, i) =>
            t.kind === "land" ? (
              <ellipse key={i} cx={t.x} cy={t.y + t.size * 0.43} rx={t.size * 0.36} ry={t.size * 0.075} fill="#0a1524" opacity="0.3" />
            ) : t.kind === "water" ? (
              <g key={i} fill="none" stroke="#fff" strokeLinecap="round">
                <ellipse cx={t.x} cy={t.y + t.size * 0.4} rx={t.size * 0.46} ry={t.size * 0.1} strokeOpacity="0.22" strokeWidth="2.4" />
                <ellipse cx={t.x} cy={t.y + t.size * 0.4} rx={t.size * 0.66} ry={t.size * 0.16} strokeOpacity="0.09" strokeWidth="2.4" />
              </g>
            ) : null,
          )}
        </g>
        {/* The lane: a band of lighter water with a dotted line down its middle. */}
        <path d={laneOf(lane)} fill="none" stroke="#fff" strokeOpacity="0.06" strokeWidth={Math.round(size * 0.36)} strokeLinecap="round" strokeLinejoin="round" />
        <path d={laneOf(lane)} fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="0.1 15" />
        {last >= 0 && <path className="vm-gold" d={laneOf(lane.slice(0, last + 1))} />}
        {next >= 0 && <path className={cn("vm-gold", sailIn && !reduced && "vm-gold--sailing")} d={pathOf(lane[next])} strokeDasharray={`${wake} 9999`} style={{ "--wake": wake } as CSSProperties} />}
      </svg>
      {scene.things.map((t, i) => (
        <span key={i} className={cn("vm-thing", !reduced && (t.kind === "land" ? (t.size > 80 ? "vm-sway" : "") : "vm-drift"))} style={{ left: t.x - t.size / 2, top: t.y - t.size / 2, animationDelay: `${-i * 1.3}s` }}>
          <Glyph e={t.e} size={t.size} />
        </span>
      ))}
      {next >= 0 && (
        <span
          className={cn("vm-boat", sailIn && !reduced && "vm-boat--sailing")}
          style={{ offsetPath: `path("${pathOf(lane[next])}")`, "--short": `${short}px`, "--from": stops[next - 1]?.dir ?? 1, "--to": stops[next].dir } as CSSProperties}
        >
          <span className="vm-boat__face">
            <SideBoat look={look} size={boat} bob={!reduced} showTrail />
          </span>
        </span>
      )}
    </div>
  );
}

/** One level on the lane: gold when passed (with its stars), the subject's color when it's next,
 *  quiet glass with its number while it isn't open yet. */
function Level({ l, x, y, base, tone, canSkip, reduced, shakeN, onTap }: { l: MapLesson; x: number; y: number; base: number; tone: string; canSkip: boolean; reduced: boolean; shakeN: number; onTap: () => void }) {
  const isNext = l.state === "next";
  const done = l.state === "done";
  const boss = l.lesson.kind === "boss";
  const review = l.lesson.kind === "review";
  const testOut = l.state === "locked" && boss && canSkip;
  const locked = l.state === "locked" && !testOut;
  const size = Math.round(base * (boss ? 1.2 : isNext ? 1.12 : 1));
  // What a buoy is made of: gold once it's passed, the subject's light when it's open, glass while
  // it's locked, violet for a boss.
  const kind = done ? "done" : locked ? "locked" : boss ? "boss" : "open";
  const fill = kind === "done" ? "#f6c453" : kind === "locked" ? "#1a2b43" : kind === "boss" ? "#8f73f8" : tone;
  const ink = kind === "done" ? "#4a3200" : kind === "locked" ? "#8fa2b8" : /^#fff/i.test(onColor(fill)) ? "#ffffff" : "#0a1524";
  return (
    <div className="vm-level" style={{ left: Math.round(x - size / 2), top: Math.round(y - size / 2), width: size }}>
      <button
        type="button"
        aria-label={`Level ${l.label}: ${l.lesson.title}${done ? `, ${l.stars} of 3 stars` : testOut ? ", test out to skip ahead" : locked ? ", locked" : ""}`}
        onClick={onTap}
        className={cn("l-chunk vm-node", isNext && !reduced && "vm-node--next")}
        data-kind={kind}
        style={{ width: size, height: size, "--f": fill, "--e": "rgba(0,0,0,0.26)", color: ink } as CSSProperties}
      >
        {/* A ring inside the button, like a buoy. */}
        <span className="vm-node__ring" aria-hidden />
        <span key={shakeN} className={cn("relative flex items-center justify-center leading-none", shakeN > 0 && "l-shake")}>
          {boss ? (
            <Glyph e="🐙" size={Math.round(size * 0.6)} />
          ) : review ? (
            <Glyph e="🗺️" size={Math.round(size * 0.56)} />
          ) : (
            <span className="vm-node__n" style={{ fontSize: Math.max(15, Math.round(size * 0.29)) }}>
              {l.label}
            </span>
          )}
        </span>
        {/* Music: this level adds something to the Studio, so it shows what. */}
        {!!l.lesson.unlocks?.length && !done && (
          <span className="vm-badge vm-badge--studio l-paper" aria-label="Unlocks something for your Studio">
            <InstrumentPic id={unlockPic(l.lesson.unlocks[0])} size={Math.round(base * 0.3)} />
          </span>
        )}
        {l.assigned && !done && (
          <span className="vm-badge vm-badge--pick" aria-label="A grown-up picked this">
            <Star className="h-5 w-5 fill-current" aria-hidden />
          </span>
        )}
        {l.played && !done && !locked && !isNext && (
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
      {isNext ? (
        <span className="vm-play l-paper" aria-hidden>
          <Play className="h-4 w-4 fill-current" /> {l.played ? "Try again" : "Play"}
        </span>
      ) : done ? (
        <span className="vm-stars" aria-hidden>
          {[0, 1, 2].map((k) => (
            <Star key={k} className={cn(k === 1 ? "h-[21px] w-[21px]" : "h-[17px] w-[17px]", k < l.stars ? "fill-current text-[var(--l-gold)]" : "text-white/25")} strokeWidth={2.2} />
          ))}
        </span>
      ) : boss || review ? (
        <span className="vm-tag" aria-hidden>
          {boss ? `Boss ${l.label}` : l.label}
        </span>
      ) : null}
    </div>
  );
}

// ── The whole voyage ─────────────────────────────────────────────────────────────────────────
/** Every island in order: behind with its stars, ahead with a lock. It opens at the island you're on. */
function Voyage({ map, open, here, reduced, onVisit }: { map: MapUnit[]; open: string; here: string; reduced: boolean; onVisit: (u: MapUnit) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>(`[data-isle="${open}"]`);
    if (!el || !on) return;
    el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: first.current || reduced ? "instant" : "smooth" });
    first.current = false;
  }, [open, reduced]);
  return (
    <nav ref={strip} className="vm-strip no-scrollbar" aria-label="All the islands">
      {map.map((u) => {
        const on = u.unit.id === open;
        const done = u.lessons.filter((l) => l.state === "done").length;
        const pick = u.lessons.some((l) => l.assigned && l.state !== "done");
        return (
          <button
            key={u.unit.id}
            type="button"
            data-isle={u.unit.id}
            data-locked={!u.unlocked || undefined}
            aria-current={on ? "true" : undefined}
            aria-label={`Island ${u.unit.n}, ${u.unit.title}. ${u.unlocked ? `${done} of ${u.lessons.length} levels` : "Locked"}${u.unit.id === here ? ". Your boat is here" : ""}`}
            onClick={() => onVisit(u)}
            className={cn("l-chunk vm-stop", on && "l-paper")}
          >
            <span className="vm-stop__mark">
              <GlyphRow s={u.unit.emoji} size={36} />
            </span>
            <span className="min-w-0">
              <span className="vm-stop__name">{u.unit.title}</span>
              <span className="vm-stop__sub">
                {!u.unlocked ? (
                  <>
                    <Lock className="h-[13px] w-[13px]" strokeWidth={2.6} aria-hidden /> Island {u.unit.n}
                  </>
                ) : u.unit.id === here ? (
                  <>
                    <Sailboat className="h-[15px] w-[15px]" strokeWidth={2.4} aria-hidden /> {done} of {u.lessons.length}
                  </>
                ) : (
                  <>
                    <Star className="h-[14px] w-[14px] fill-current text-[var(--l-gold)]" aria-hidden /> {u.stars} of {u.maxStars}
                  </>
                )}
              </span>
            </span>
            {pick && (
              <span className="vm-stop__pick" role="img" aria-label="A grown-up picked a level here">
                <Star className="h-4 w-4 fill-current" aria-hidden />
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/** The card that opens when a level is tapped. */
function LevelSheet({ picked, tone, onClose, onStart }: { picked: Pick; tone: string; onClose: () => void; onStart: () => void }) {
  const l = picked.lesson;
  return (
    <div className="vm-sheet" role="dialog" aria-modal="true" aria-label={`Level ${picked.label}, ${l.title}`} onClick={onClose}>
      <div className="l-panel vm-sheet__card l-rise" style={{ "--tone": tone } as CSSProperties} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="vm-sheet__x" aria-label="Back to the map" onClick={onClose}>
          <X className="h-6 w-6" strokeWidth={2.4} aria-hidden />
        </button>
        <span className="vm-sheet__art l-paper" aria-hidden>
          <GlyphRow s={l.emoji} size={62} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="l-kicker" style={{ color: `color-mix(in srgb, ${tone} 72%, #ffffff)` }}>
            Level {picked.label}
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
              <FastForward className="h-5 w-5 shrink-0" aria-hidden /> Beat the boss to skip this island.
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
