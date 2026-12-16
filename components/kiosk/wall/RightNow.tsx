"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRight, ListChecks, Sprout, Star } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskState, KioskStep } from "@/lib/kiosk/types";
import { stepPlan, type KidNow, type NowBoard } from "@/lib/kiosk/routineDay";
import { spoken, stepOptions } from "@/lib/kiosk/steps";
import { setSubTicks, tickKey, useSubTicks } from "@/lib/kiosk/subTicks";
import { feedback, speak, speakAfter } from "@/lib/kiosk/feedback";
import { childColor, memberInk, memberTint, onColor } from "@/lib/kiosk/colors";
import { intensityOf, scaleCount } from "@/lib/kiosk/motion";
import { serviceDay } from "@/lib/kiosk/time";
import { childToMember, firstName } from "@/lib/members";
import { MemberAvatar } from "../Member";
import { ParentGate } from "../ParentGate";
import { Pressable } from "../Pressable";
import { StepPic } from "../StepPic";
import { solidFill, StepLeaving, StepStage, UndoPill } from "../step/StepStage";
import { REST_MS, useStepBook, type Pending } from "../step/useStepBook";
import { DrawCheck } from "../fx/DrawCheck";
import { Rolling } from "../fx/Rolling";
import { WallPortal } from "../fx/WallPortal";
import { useBox } from "../fx/useBox";
import { NowBoat, NowLighthouse } from "./DayBar";
import { cn } from "@/lib/cn";
import { earnFact } from "@/lib/kiosk/pinAsk";
import { focusOn, focusTimes } from "@/lib/kiosk/focus";
import { answerClock, finishClock, markStarted, startKey, useFocusClocks, useStarted } from "@/lib/kiosk/focusClock";
import { FOCUS_BACK, FOCUS_ONTIME, FOCUS_PLAN, FOCUS_STILL, pickLine } from "@/lib/kiosk/coach";
import { FocusKeep, FocusStart } from "../focus/FocusStart";
import { ColorWeek, kidColorWeek } from "../slips/ColorWeek";
import { RankLine } from "../voyage/RankMark";
import { kidMiles, voyageOf } from "@/lib/kiosk/voyage";
import { MILES, standing } from "@/lib/voyage";
import { lanePlaces, markKey, spotDay, tideGone, type SpotTodo } from "@/lib/kiosk/crew";
import type { KidBoats } from "./kidBoats";
import { ChoreLine } from "./KidSpot";
import type { ChoreMarks } from "./useChoreMarks";

type Kiosk = ReturnType<typeof useKiosk>;

/* ─────────────────────────────────────────────────────────────────────────────
   RIGHT NOW — the routine board on Today. While a routine's time is open (school
   morning, after school, bedtime) the wall shows every kid side by side, and for each
   kid ONE thing: the next step, big, with one big button. Built for ADHD brains:
     • one step at a time — nothing to scan, nothing to choose between;
     • time you can SEE — a tide going out, not a number to work out;
     • the reward is instant and soft — the check draws itself, lights drift up, the
       next step floats in; a wrong tap has five seconds of Undo;
     • mashing doesn't win — a card rests a moment after each step;
     • everything happens right here — no screen to open, nothing to navigate.
   ──────────────────────────────────────────────────────────────────────────── */

/** A grounded kid's card is this warm amber, so they can see today is different. */
const GROUNDED = "#E0A33B";
const stamp = () => Date.now();

export function RightNow({
  kiosk,
  board,
  filter,
  right,
  order,
  spot = null,
  rest,
  boats = null,
  marks,
  run = 0,
  onOpenChild,
}: {
  kiosk: Kiosk;
  board: NowBoard;
  /** A kid picked in the top bar — just their card. */
  filter: string | null;
  /** The "Right now | Schedule" switch. */
  right?: ReactNode;
  /** Every kid, in the family's order: everyone is always on Today, in the same place. */
  order: string[];
  /** A kid whose routine isn't open this minute keeps their spot BESIDE the cards (a family of
   *  up to four). Null: those kids are the short rows in `rest`, under the cards. */
  spot?: ((childId: string, index: number) => ReactNode) | null;
  rest?: ReactNode;
  /** Draws a kid's own boat for the lane (null: boats are switched off on this wall). */
  boats?: KidBoats | null;
  /** Checking chores off (a kid who's finished their routine sees their chores on their card). */
  marks: ChoreMarks;
  /** Days in a row every kid has finished a routine (said once everyone's ready). */
  run?: number;
  onOpenChild: (childId: string) => void;
}) {
  const state = kiosk.state as KioskState;
  const today = serviceDay(state);
  const book = useStepBook(kiosk);
  const { pending } = book;

  const kids = filter && board.kids.some((k) => k.child.id === filter) ? board.kids.filter((k) => k.child.id === filter) : board.kids;
  const rows = kids.map((kid) => {
    const p = pending[kid.child.id] ?? null;
    const saved = state.progress[kid.child.id]?.date === today ? state.progress[kid.child.id].completed : [];
    const done = p && !saved.includes(p.id) ? [...saved, p.id] : saved;
    return { kid, done, saved, pending: p, plan: stepPlan(kid.steps, done) };
  });
  const allReady = rows.every((r) => r.plan.finished);
  // The clock that matters is the first one to run out among kids with something left.
  const clock = [...(allReady ? rows : rows.filter((r) => !r.plan.finished))].sort((a, b) => a.kid.closesIn - b.kid.closesIn)[0]?.kid;
  const stepsLeft = rows.reduce((n, r) => n + (r.plan.finished ? 0 : r.kid.steps.filter((s) => !r.done.includes(s.id)).length), 0);
  const n = kids.length;
  // Everyone, in the family's order: a card for a kid whose routine is open, their spot for one
  // whose isn't. (One kid picked in the top bar: just their card, as big as it goes.)
  const picked = !!filter && kids.length === 1 && board.kids.length > 1;
  const onBoard = (id: string) => board.kids.some((k) => k.child.id === id);
  const mixed = !!spot && !picked && order.length <= 8;
  // Up to four kids share one row; a bigger family is two rows (three or four across).
  const perRow = order.length <= 4 ? Math.max(1, order.length) : order.length <= 6 ? 3 : 4;
  const lines = mixed ? Array.from({ length: Math.ceil(order.length / perRow) }, (_, r) => order.slice(r * perRow, (r + 1) * perRow)) : [];
  const twoRows = mixed ? lines.length > 1 : n > 4;
  const card = (r: Row, i: number, fit: { dense: boolean; narrow: boolean; solo: boolean; roomy: boolean }) => (
    <KidCard
      key={r.kid.child.id}
      index={i}
      {...fit}
      kiosk={kiosk}
      today={today}
      marks={marks}
      row={r}
      hold={!!book.rushing[r.kid.child.id]}
      onFinish={(step, ok) => book.finishStep(r.kid, step, r.done, ok)}
      onUndo={() => book.undo(r.kid.child.id)}
      onOpen={() => onOpenChild(r.kid.child.id)}
    />
  );
  const lane = boats
    ? rows.map((r) => {
        const counted = r.kid.steps.filter((s) => !(r.plan.finished && s.id === r.plan.treat?.id));
        return { kid: r.kid, share: r.plan.finished ? 1 : counted.length ? counted.filter((s) => r.done.includes(s.id)).length / counted.length : 0 };
      })
    : null;

  return (
    <section className="flex h-full min-h-0 flex-col gap-4 px-5 pb-5 pt-4" aria-label="Right now">
      <header className="tide-in shrink-0">
        <div className="flex items-center gap-6">
          <div className="min-w-0 flex-1">
            <h1 key={allReady ? "ready" : "now"} className="tide-in truncate font-display text-[32px] font-extrabold leading-tight tracking-tight text-ktext">
              {allReady ? (n > 1 ? "Everyone's ready!" : `${firstName(kids[0].child.name)} is ready!`) : (board.title ?? "Right now")}
            </h1>
            <p className="mt-1 text-[16px] font-medium leading-none text-kmute">
              {allReady ? (run >= 2 && n > 1 ? `That's ${run} days in a row for everyone.` : "Look at that. Nothing left to do.") : stepsLeft === 1 ? "One step to go" : `${stepsLeft} steps to go${n > 1 ? " together" : ""}`}
            </p>
          </div>
          {clock && <TimeLeft minutes={clock.closesIn} until={clock.closesAt} ready={allReady} />}
          {right && <div className="shrink-0">{right}</div>}
        </div>
        {clock && (lane && boats ? <Lane left={clock.closesIn} total={clock.windowMin} ready={allReady} crew={lane} boats={boats} dense={twoRows} /> : <TideBar left={clock.closesIn} total={clock.windowMin} ready={allReady} />)}
      </header>

      {mixed ? (
        <div className="now-rows" data-many={lines.length > 1 || undefined}>
          {lines.map((ids, li) => {
            // Everyone's column is the same width, a card or a spot: a kid's place on the wall
            // never changes size when their routine opens or ends (a narrower spot beside the cards
            // read as squeezed: asked for 2026-12-15).
            const cards = ids.filter(onBoard).length;
            const across = ids.length;
            return (
              <div
                key={ids[0]}
                className="now-grid"
                style={{ "--cols": ids.map(() => "minmax(0, 1fr)").join(" "), flexGrow: cards > 0 ? 1 : ROW_OF_SPOTS } as CSSProperties}
              >
                {ids.map((id, k) => {
                  const i = li * perRow + k;
                  const r = rows.find((x) => x.kid.child.id === id);
                  return r ? card(r, i, { dense: twoRows, narrow: across >= 3.5, solo: order.length === 1, roomy: !twoRows && across <= 2.05 }) : spot!(id, i);
                })}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className={cn(
            "grid min-h-0 flex-1 gap-4",
            n <= 1
              ? "grid-cols-1"
              : n === 2
                ? "grid-cols-2 portrait:grid-cols-1 portrait:grid-rows-2"
                : n === 3
                  ? "grid-cols-3 portrait:grid-cols-1 portrait:grid-rows-3"
                  : n === 4
                    ? "grid-cols-4 portrait:grid-cols-2 portrait:grid-rows-2"
                    : n <= 6
                      ? "grid-cols-3 grid-rows-2 portrait:grid-cols-2 portrait:grid-rows-3"
                      : "grid-cols-4 grid-rows-2 portrait:grid-cols-2 portrait:grid-rows-4",
          )}
        >
          {rows.map((r, i) => card(r, i, { dense: n > 4, narrow: n >= 4, solo: n === 1, roomy: n <= 2 }))}
        </div>
      )}
      {rest && !mixed && <div className="shrink-0">{rest}</div>}
    </section>
  );
}

/** A row of nothing but spots (a big family's second row) is this much of a row of cards' height. */
const ROW_OF_SPOTS = 0.7;

/* ── Time you can see ─────────────────────────────────────────────────────── */

function TimeLeft({ minutes, until, ready }: { minutes: number; until: string; ready: boolean }) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return (
    <p className="shrink-0 pt-1 text-right leading-none" aria-label={`${minutes} minutes left, until ${until}`}>
      <span className="inline-flex items-baseline gap-1.5 font-display text-[32px] font-extrabold tracking-tight text-ktext">
        {h > 0 && (
          <>
            <Rolling value={h} />
            <span className="text-[18px] font-bold text-kmute">hr</span>
          </>
        )}
        {(m > 0 || h === 0) && (
          <>
            <Rolling value={m} />
            <span className="text-[18px] font-bold text-kmute">min</span>
          </>
        )}
      </span>
      <span className="mt-2 block text-[15px] font-medium leading-none text-kmute">{ready ? "to spare" : `until ${until}`}</span>
    </p>
  );
}

/** What's left of the time, as water: a little boat sails for the lighthouse, and the water still
 *  ahead of it is the time that's left. It warms to gold near the end — it never flashes and
 *  never turns red. When everyone's finished the boat sails on home and the light comes on. */
function TideBar({ left, total, ready }: { left: number; total: number; ready: boolean }) {
  const gone = Math.max(0, Math.min(0.955, 1 - left / Math.max(1, total)));
  const low = !ready && (left <= 15 || gone >= 0.8);
  const at: CSSProperties = { transform: `translate3d(${(ready ? 0.955 : gone) * 100}%, 0, 0)` };
  return (
    <div className="relative mx-4 mt-7 h-4 rounded-full" style={{ background: "var(--k-tide-track)" }} aria-hidden>
      <div className="absolute inset-0 overflow-hidden rounded-full">
        <div className="tide-left absolute inset-0 rounded-l-full" style={{ transform: `translate3d(${gone * 100}%, 0, 0)` }}>
          <span className="day-sea absolute inset-0" />
          <span className="absolute inset-0 transition-opacity duration-[2500ms]" style={{ background: "linear-gradient(90deg, #f3be5f, #f8d692)", opacity: low ? 1 : 0 }} />
          <span className="absolute inset-x-3 top-[3px] h-[4px] rounded-full bg-white/30" />
        </div>
        <span className="absolute inset-0 transition-opacity duration-[2500ms]" style={{ background: "linear-gradient(90deg, #8fd6c4, #f6cf86)", opacity: ready ? 1 : 0 }} />
      </div>
      <NowLighthouse on={ready} className="absolute -right-1 bottom-[5px]" />
      <div className={cn("pointer-events-none absolute inset-0", ready ? "tide-home" : "tide-left")} style={at}>
        <span className="absolute bottom-[4px] left-0 -translate-x-1/2">
          <NowBoat size={42} className="boat-bob block" />
        </span>
      </div>
    </div>
  );
}

/** THE LANE — the same water, with the crew on it. The water is the time that's left (it goes out
 *  toward the lighthouse, and warms to gold near the end); each kid's OWN boat is as far along as
 *  their own list, so a boat that's ahead of the water's edge is ahead of the clock. Nobody is
 *  ranked: boats that are level sit together, a finished boat moors at the lighthouse, and the
 *  light comes on when every boat is in (lib/kiosk/crew.ts says why it's built this way). */
function Lane({ left, total, ready, crew, boats, dense }: { left: number; total: number; ready: boolean; crew: { kid: KidNow; share: number }[]; boats: KidBoats; dense: boolean }) {
  const gone = Math.min(0.955, tideGone(left, total));
  const low = !ready && (left <= 15 || gone >= 0.8);
  const size = dense ? 42 : 56;
  const places = lanePlaces(crew.map((c) => c.share));
  return (
    <div className="lane" data-dense={dense || undefined} aria-hidden>
      <div className="absolute inset-0 overflow-hidden rounded-full">
        <div className="tide-left absolute inset-0 rounded-l-full" style={{ transform: `translate3d(${gone * 100}%, 0, 0)` }}>
          <span className="day-sea absolute inset-0" />
          <span className="absolute inset-0 transition-opacity duration-[2500ms]" style={{ background: "linear-gradient(90deg, #f3be5f, #f8d692)", opacity: low ? 1 : 0 }} />
          <span className="absolute inset-x-3 top-[3px] h-[4px] rounded-full bg-white/30" />
        </div>
        <span className="absolute inset-0 transition-opacity duration-[2500ms]" style={{ background: "linear-gradient(90deg, #8fd6c4, #f6cf86)", opacity: ready ? 1 : 0 }} />
      </div>
      <NowLighthouse on={ready} className="absolute -right-1 bottom-[5px]" />
      {crew.map(({ kid }, i) => (
        <div key={kid.child.id} className="lane__boat" style={{ transform: `translate3d(${places[i] * 94}%, 0, 0)`, zIndex: i + 1 }}>
          <span>
            <span className="boat-bob block" style={{ animationDelay: `${-1.1 * i}s` }}>
              {boats(kid.child, size)}
            </span>
            <span className="lane__face">
              <MemberAvatar member={{ ...childToMember(kid.child), color: kid.grounded ? GROUNDED : childColor(kid.child) }} size={dense ? 22 : 26} />
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── One kid ──────────────────────────────────────────────────────────────── */

type Row = { kid: KidNow; done: string[]; saved: string[]; pending: Pending | null; plan: ReturnType<typeof stepPlan> };

function kidSettings(kid: KidNow) {
  const s = (kid.child.settings ?? {}) as Record<string, unknown>;
  const sound = s.sound !== false;
  return {
    sound,
    haptics: s.haptics !== false,
    readAloud: s.readAloud !== false && sound,
    autoRead: s.autoRead === true,
    intensity: intensityOf(s.sensory),
    still: s.reducedMotion === true,
  };
}

function KidCard({
  index,
  dense,
  narrow,
  solo,
  roomy,
  kiosk,
  today,
  marks,
  row,
  hold,
  onFinish,
  onUndo,
  onOpen,
}: {
  index: number;
  dense: boolean;
  /** Four kids or more: no room for every little part at once. */
  narrow: boolean;
  solo: boolean;
  /** One or two cards: room for the week of colors beside the name, with the days' letters. */
  roomy: boolean;
  kiosk: Kiosk;
  today: string;
  marks: ChoreMarks;
  row: Row;
  /** They're ticking in a rush: the big button wants a press and hold. */
  hold: boolean;
  /** `ok`: a grown-up's PIN said yes, so it's saved at once — no take-backs. */
  onFinish: (step: KioskStep, ok: boolean) => Pending | null;
  onUndo: () => void;
  onOpen: () => void;
}) {
  const { kid, done, saved, pending, plan } = row;
  const { child, grounded } = kid;
  const state = kiosk.state as KioskState;
  const set = kidSettings(kid);
  const fx = { sound: set.sound, haptics: set.haptics, intensity: set.intensity };
  const tone = grounded ? GROUNDED : childColor(child);
  const member = childToMember(child);
  // Their week of school colors, beside how far they are (when the family shows it on Today).
  const colors = kidColorWeek(state, child);
  const colorWeek = colors?.chart.board ? colors : null;
  // (Four cards across: no room for the week beside the name, so it takes the line under it.)
  const weekBelow = narrow && !dense;
  // Their rank on the voyage (lib/voyage.ts). A step just ticked counts at once.
  const known = voyageOf(state).on ? kidMiles(state, child.id) : null;
  const stand = known == null ? null : standing(known + (pending && !saved.includes(pending.id) ? MILES.step : 0));
  const allTicks = useSubTicks(today);
  // ADHD support (lib/kiosk/focus.ts): this kid's step is timed, and the bell calls them back.
  const focus = focusOn(child);
  const timed = focusTimes(child);
  const clocks = useFocusClocks();
  const startedSet = useStarted();
  // What the wall said about a step finished after the bell ("You came back to it").
  const [praise, setPraise] = useState<{ text: string; n: number } | null>(null);

  // Done with the routine: the chores that are still theirs today are right here (ticked ones
  // stay a few seconds, so a wrong tap can be taken back).
  const chores = plan.finished && !plan.treat ? spotDay(state, child, marks.pending).todos.filter((t) => !t.done || marks.pending.has(markKey(child.id, t.chore.id))) : [];
  const [leaving, setLeaving] = useState<{ step: KioskStep; n: number } | null>(null);
  // A card that's wide but not big lays its step out side by side, and then there's no room for
  // every little part of it: it shows one part at a time, like a small card does.
  // (The stage goes side by side from the same shape the stylesheet uses: `@container now-stage`.)
  const [stageRef, stage] = useBox<HTMLDivElement>();
  const tight = narrow || (!!stage && stage.w / Math.max(1, stage.h) >= 1.36 && stage.w < 500);
  const [gate, setGate] = useState<KioskStep | null>(null);
  const [listing, setListing] = useState(false);
  const resting = useRef(0); // until when taps on this card are ignored
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);
  // The step list folds itself away, so the board always comes back to one thing.
  useEffect(() => {
    if (!listing) return;
    const t = window.setTimeout(() => setListing(false), 25_000);
    return () => window.clearTimeout(t);
  }, [listing, done.length]);

  const counted = kid.steps.filter((s) => !(plan.finished && s.id === plan.treat?.id));
  const doneCount = counted.filter((s) => done.includes(s.id)).length;
  const total = counted.length;
  const points = (state.points[child.id] ?? 0) + (pending && !saved.includes(pending.id) ? pending.points : 0);
  // They've begun it once they press "Let's go" (or anything of it is already done).
  const begun = !focus || doneCount > 0 || startedSet.has(startKey(today, child.id, kid.routine.id));
  const clock = timed && begun && plan.now && clocks.get(child.id)?.stepId === plan.now.id ? (clocks.get(child.id) ?? null) : null;
  const still = () => {
    if (!answerClock(child.id, stamp())) return;
    feedback("select", fx);
    if (set.readAloud) speak(FOCUS_STILL);
  };
  function begin() {
    markStarted(today, child.id, kid.routine.id);
    feedback("navigate-in", fx);
    if (!set.readAloud) return;
    const first = plan.now;
    if (timed) speak(FOCUS_PLAN);
    if (first) speakAfter(spoken(first), true, 450);
  }

  function complete(step: KioskStep, approved = false) {
    const now = stamp();
    if (done.includes(step.id) || (!approved && now < resting.current)) return;
    if (step.kind === "approval" && state.pinHash && !approved) {
      feedback("tap", fx);
      setGate(step);
      return;
    }
    resting.current = now + REST_MS;
    const p = onFinish(step, approved);
    if (!p) return;
    // ADHD support: what gets said is what they DID — stayed with it, or came back to it.
    const how = focus ? finishClock(child.id, step.id, now) : null;
    const line = how && !grounded && !p.routineDone ? pickLine(how === "back" ? FOCUS_BACK : FOCUS_ONTIME) : p.line;
    feedback(p.routineDone ? "arrival" : "step-complete", { ...fx, progress: (doneCount + 1) / Math.max(1, total), say: set.readAloud ? line : undefined });
    if (how === "back" && !grounded && !p.routineDone) {
      setPraise({ text: line, n: now });
      timers.current.push(window.setTimeout(() => setPraise((v) => (v?.n === now ? null : v)), 4200));
    }
    setLeaving({ step, n: now });
    timers.current.push(window.setTimeout(() => setLeaving((l) => (l?.n === now ? null : l)), REST_MS));
    if ((set.autoRead || focus) && set.readAloud && !p.routineDone) {
      // (After the praise has finished, not on top of it.)
      const next = stepPlan(kid.steps, p.done).now;
      if (next) speakAfter(spoken(next), true, 450);
    }
  }

  function tick(step: KioskStep, i: number) {
    if (stamp() < resting.current) return;
    answerClock(child.id, stamp()); // (a touch on their step answers the bell)
    const parts = stepOptions(step.substeps).length;
    const cur = allTicks[tickKey(child.id, step.id)] ?? [];
    const next = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
    setSubTicks(today, child.id, step.id, next);
    if (next.length >= parts) complete(step);
    else feedback(cur.includes(i) ? "undo" : "select", fx);
  }

  function undoLast() {
    if (!pending) return;
    if (pending.step?.kind === "substep") setSubTicks(today, child.id, pending.id, []);
    setLeaving(null);
    resting.current = 0;
    onUndo();
  }

  return (
    <article
      data-tint={tone}
      aria-label={`${child.name}: ${plan.finished ? "all done" : (plan.now?.label ?? "")}`}
      className={cn("now-card tide-in", dense && "now-card--dense", solo && "now-card--solo")}
      style={{ "--tone": tone, "--i": index + 1 } as CSSProperties}
    >
      {/* who, how far, how many stars */}
      <div className="flex shrink-0 items-center gap-3">
        <Pressable haptics={set.haptics} fx="navigate-in" onClick={onOpen} aria-label={`Open ${child.name}'s day`} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left">
          <MemberAvatar member={{ ...member, color: tone }} size={dense ? 46 : 60} progress={total ? doneCount / total : 1} />
          <span className="min-w-0">
            <span className={cn("block truncate font-display font-extrabold leading-tight text-ktext", dense ? "text-[18px]" : "text-[23px]")}>{firstName(child.name)}</span>
            <span className="flex items-center gap-1.5 text-[15px] font-semibold text-kmute">
              {grounded && <Sprout className="h-4 w-4 shrink-0 text-kwarn" strokeWidth={2.4} aria-label="Grounded" />}
              <span className="whitespace-nowrap tabular-nums">
                {doneCount} of {total}
              </span>
              {colorWeek && !roomy && !weekBelow && <ColorWeek week={colorWeek.week} chart={colorWeek.chart} size={dense ? 12 : 17} letters={false} className="ml-1.5" />}
            </span>
          </span>
        </Pressable>
        {colorWeek && roomy && <ColorWeek week={colorWeek.week} chart={colorWeek.chart} size={22} className="mr-2 shrink-0" />}
        <span className="flex shrink-0 items-center gap-1.5 text-kbeacon">
          <Star className={cn("fill-current", dense ? "h-4 w-4" : "h-5 w-5")} />
          <Rolling value={points} className={cn("font-display font-bold", dense ? "text-[17px]" : "text-[20px]")} />
        </span>
      </div>
      {colorWeek && weekBelow && <ColorWeek week={colorWeek.week} chart={colorWeek.chart} size={16} letters={false} className="-mt-1.5 shrink-0 self-start pl-[72px]" />}
      {/* their rank: every step ticked here is a mile, so the meter moves as they go */}
      {stand && <RankLine stand={stand} words={dense ? "name" : "full"} className={cn("-my-1.5 px-0.5", dense && "now-rank--dense")} />}

      {/* the one thing */}
      <div ref={stageRef} className="now-stage relative min-h-0 flex-1">
        {listing && !plan.finished ? (
          <StepList kid={kid} done={done} tone={tone} strict={kid.routine.strict_order === true} now={plan.now} onTap={complete} onBack={() => setListing(false)} />
        ) : plan.finished ? (
          <Finished
            key={plan.treat?.id ?? "done"}
            kid={kid}
            treat={plan.treat}
            tone={tone}
            delay={leaving ? 900 : 0}
            chores={chores}
            dense={dense}
            pending={(id) => marks.pending.has(markKey(child.id, id))}
            burst={(id) => marks.burst === markKey(child.id, id)}
            onChore={(t) => marks.tap(member, t.chore)}
            onTreat={() => plan.treat && complete(plan.treat)}
            onOpen={onOpen}
          />
        ) : plan.now && !begun ? (
          <FocusStart key="start" name={kid.routine.name} steps={total} until={kid.closesAt} tone={tone} bell={timed} onGo={begin} />
        ) : plan.now ? (
          <StepStage
            key={plan.now.id}
            step={plan.now}
            tone={tone}
            clock={clock}
            onStill={still}
            timerId={`${today}:${child.id}:${plan.now.id}`}
            eyebrow={kid.routine.type === "first_then" && plan.now.step_type === "first" ? "First" : null}
            delay={leaving ? 860 : 0}
            ticks={allTicks[tickKey(child.id, plan.now.id)] ?? []}
            dense={dense}
            narrow={tight}
            sound={set.sound}
            hold={hold}
            onDone={() => complete(plan.now!)}
            onTick={(i) => tick(plan.now!, i)}
            onSpeak={() => {
              answerClock(child.id, stamp());
              speak(spoken(plan.now!), set.sound);
            }}
          />
        ) : null}
        <FocusKeep on={timed && begun && !plan.finished} day={today} childId={child.id} routineId={kid.routine.id} step={plan.now} closesIn={kid.closesIn} left={Math.max(1, total - doneCount)} />

        {/* the step just finished lifts away */}
        {leaving && !set.still && (
          <StepLeaving key={leaving.n} icon={leaving.step.icon} label={leaving.step.label} tone={tone} count={scaleCount(dense ? 12 : 22, set.intensity)} spread={dense ? 110 : 180} />
        )}
      </div>

      {/* what's next, a way back, and how far along */}
      <footer className={cn("shrink-0", dense && "flex items-center gap-2")}>
        <div className={cn("flex items-center justify-between gap-2", dense ? "order-2" : "min-h-11")}>
          {dense ? null : praise ? (
            <p key={praise.n} className="tide-in line-clamp-2 min-w-0 text-[15px] font-semibold leading-snug text-kbeacon" aria-live="polite">
              {praise.text}
            </p>
          ) : pending && grounded && leaving == null ? (
            <p key={pending.line} className="tide-in line-clamp-2 min-w-0 text-[15px] font-semibold leading-snug text-kwarn" aria-live="polite">
              {pending.line}
            </p>
          ) : !begun && plan.now && !plan.finished && !listing ? (
            <p key="first" className="tide-fade flex min-w-0 items-center gap-1.5 text-[15px] font-medium text-kmute">
              First <StepPic e={plan.now.icon} className="h-[22px] w-[22px] text-[17px]" />
              <span className="min-w-0 truncate font-semibold text-ktext/80">{plan.now.label}</span>
            </p>
          ) : plan.then && !plan.finished && !listing ? (
            <p key={plan.then.id} className="tide-fade flex min-w-0 items-center gap-1.5 text-[15px] font-medium text-kmute">
              Then <StepPic e={plan.then.icon} className="h-[22px] w-[22px] text-[17px]" />
              <span className="min-w-0 truncate font-semibold text-ktext/80">{plan.then.label}</span>
            </p>
          ) : (
            <span />
          )}
          {pending ? <UndoPill id={pending.id} tone={tone} onClick={undoLast} /> : null}
        </div>
        {!plan.finished && (
          <button
            type="button"
            onClick={() => {
              feedback("select", fx);
              setListing((v) => !v);
            }}
            aria-label={listing ? "Back to one step" : `All ${total} steps`}
            className={cn("flex min-h-11 min-w-0 items-center gap-2.5", dense ? "flex-1" : "w-full")}
          >
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              {counted.map((s) => {
                const d = done.includes(s.id);
                const cur = s.id === plan.now?.id;
                return <span key={s.id} className="now-dot" style={{ background: d ? tone : cur ? memberTint(tone, 45) : "var(--k-tide-track)", flexGrow: cur ? 2.2 : 1 }} />;
              })}
            </span>
            <ListChecks className={cn("h-5 w-5 shrink-0 transition-colors", listing ? "text-kwater" : "text-ksubtle")} />
          </button>
        )}
      </footer>

      {gate && (
        <WallPortal>
          <ParentGate
            verify={kiosk.verifyPin}
            ask={{
              whoId: child.id,
              lead: `${firstName(child.name)} says this is done`,
              what: gate.label,
              pic: gate.icon,
              icon: "check",
              facts: [kid.routine.name, ...earnFact(gate.reward_points)],
              does: "Have a look, then enter your PIN.",
              resume: { k: "step", childId: child.id, stepId: gate.id },
            }}
            face={<MemberAvatar member={{ ...member, color: tone }} size={40} />}
            onSuccess={() => {
              const s = gate;
              setGate(null);
              complete(s, true);
            }}
            onCancel={() => setGate(null)}
          />
        </WallPortal>
      )}
    </article>
  );
}

/* ── Every step, when someone wants to see them all ───────────────────────── */

function StepList({ kid, done, tone, strict, now, onTap, onBack }: { kid: KidNow; done: string[]; tone: string; strict: boolean; now: KioskStep | null; onTap: (s: KioskStep) => void; onBack: () => void }) {
  return (
    <ul className="no-scrollbar absolute inset-x-0 inset-y-1 space-y-1.5 overflow-y-auto">
      {kid.steps.map((s, i) => {
        const d = done.includes(s.id);
        // Steps with parts, choices or a PIN finish on their own big card; "in order" means in order.
        const plain = s.kind !== "choice" && s.kind !== "substep";
        const cur = s.id === now?.id;
        const can = !d && plain && (!strict || cur) && kid.routine.type !== "first_then";
        return (
          <li key={s.id} className="tide-in" style={{ "--i": i } as CSSProperties}>
            <button
              type="button"
              disabled={!can && !cur}
              onClick={() => (can ? onTap(s) : onBack())}
              className="kiosk-tap flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left"
              style={{ background: cur ? memberTint(tone, 18) : "transparent" }}
            >
              <StepPic e={s.icon} className="h-8 w-8 shrink-0 text-[24px]" />
              <span className={cn("min-w-0 flex-1 truncate text-[17px] font-semibold", d ? "text-kmute line-through decoration-2" : "text-ktext", !can && !d && !cur && "opacity-70")}>{s.label}</span>
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                style={d ? { background: tone, color: onColor(tone) } : { boxShadow: `inset 0 0 0 2px ${memberTint(tone, can ? 60 : 25)}` }}
              >
                {d && <DrawCheck className="h-[18px] w-[18px]" strokeWidth={3.4} />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ── Done ─────────────────────────────────────────────────────────────────── */

function Finished({
  kid,
  treat,
  tone,
  delay,
  chores,
  dense,
  pending,
  burst,
  onChore,
  onTreat,
  onOpen,
}: {
  kid: KidNow;
  treat: KioskStep | null;
  tone: string;
  delay: number;
  /** Chores that are still theirs today: ticked right here, no screen to open. */
  chores: SpotTodo[];
  dense: boolean;
  pending: (choreId: string) => boolean;
  burst: (choreId: string) => boolean;
  onChore: (t: SpotTodo) => void;
  onTreat: () => void;
  onOpen: () => void;
}) {
  const list = treat ? [] : chores.slice(0, dense ? 1 : 2);
  const more = treat ? 0 : chores.filter((t) => !t.done).length - list.filter((t) => !t.done).length;
  return (
    <div className="step-in now-step relative" data-chores={list.length > 0 || undefined} style={{ animationDelay: `${delay}ms` }}>
      <span
        className="sunrise pointer-events-none absolute left-1/2 top-[-6%] aspect-square w-[118%] rounded-full"
        style={{ background: `radial-gradient(circle, ${memberTint(tone, 26)}, transparent 62%)`, animationDelay: `${delay}ms` }}
        aria-hidden
      />
      <div className="now-words">
        <span className="now-picbtn relative">
          <span className="now-pic" style={{ background: memberTint(tone, 26) }}>
            {treat ? (
              <span className="now-pic-face step-float">
                <StepPic e={treat.icon} />
              </span>
            ) : (
              <DrawCheck className="now-check h-[54%] w-[54%]" strokeWidth={2.6} />
            )}
          </span>
        </span>
        <div className="now-text relative">
          <h2 className="now-label font-display font-extrabold tracking-tight text-ktext">{treat ? treat.label : "All done!"}</h2>
          <p className="now-hint font-medium text-kmute">
            {treat ? "Everything else is done. You earned it!" : kid.grounded ? "That's how you show you're ready." : list.length ? `${kid.routine.name} is finished. Nice work.` : "Everything's finished. Nice work."}
          </p>
        </div>
      </div>
      <div className="now-ctl relative text-center">
        {treat ? (
          <Pressable haptics onClick={onTreat} className="now-go flex w-full items-center justify-center rounded-[22px] font-display font-extrabold" style={solidFill(tone)}>
            Let&apos;s go!
          </Pressable>
        ) : list.length > 0 ? (
          <div className="now-chores">
            <p className="now-chores__head">
              <span>Still yours today</span>
              {more > 0 && (
                <button type="button" onClick={onOpen} className="now-chores__more">
                  {more} more <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </p>
            <ul className="spot__rows">
              {list.map((t) => (
                <ChoreLine key={t.chore.id} todo={t} tone={tone} ink={tone.startsWith("#") ? onColor(tone) : "#fff"} dense={dense} pending={pending(t.chore.id)} burst={burst(t.chore.id)} onTap={() => onChore(t)} />
              ))}
            </ul>
          </div>
        ) : (
          <Pressable
            haptics
            fx="navigate-in"
            onClick={onOpen}
            className="kiosk-tap inline-flex items-center gap-1 rounded-full px-5 text-[16px] font-bold"
            style={{ color: memberInk(tone, 60), background: memberTint(tone, 16) }}
          >
            {kid.also.length > 0 ? kid.also[0].name : "My day"} <ChevronRight className="h-5 w-5" />
          </Pressable>
        )}
      </div>
    </div>
  );
}
