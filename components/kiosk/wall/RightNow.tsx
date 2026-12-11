"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRight, ListChecks, ShieldCheck, Sprout, Star, Timer, Undo2, Users, Volume2 } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskState, KioskStep } from "@/lib/kiosk/types";
import { afterStep, stepPlan, type KidNow, type NowBoard } from "@/lib/kiosk/routineDay";
import { reportGroundedDayDone } from "@/lib/kiosk/groundedDone";
import { spoken, stepMinutes, stepOptions } from "@/lib/kiosk/steps";
import { setSubTicks, tickKey, useSubTicks } from "@/lib/kiosk/subTicks";
import { ageBand, GROUNDED_DAY_DONE, GROUNDED_ROUTINE_DONE, GROUNDED_STEP, pickLine } from "@/lib/kiosk/coach";
import { cheer, doneLine, feedback, play, speak } from "@/lib/kiosk/feedback";
import { childColor, memberInk, memberTint, onColor } from "@/lib/kiosk/colors";
import { intensityOf, scaleCount } from "@/lib/kiosk/motion";
import { serviceDay } from "@/lib/kiosk/time";
import { childToMember, firstName } from "@/lib/members";
import { Confetti } from "../Confetti";
import { MemberAvatar } from "../Member";
import { ParentGate } from "../ParentGate";
import { Pressable } from "../Pressable";
import { StepPic } from "../StepPic";
import { DrawCheck } from "../fx/DrawCheck";
import { Rolling } from "../fx/Rolling";
import { WallPortal } from "../fx/WallPortal";
import { NowBoat, NowLighthouse } from "./DayBar";
import { cn } from "@/lib/cn";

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
/** How long a finished step can be taken back. */
const UNDO_MS = 5000;
/** A card rests this long after a step (the check drawing itself), so mashing doesn't win. */
const REST_MS = 1300;

type Pending = { childId: string; step: KioskStep; done: string[]; routineDone: boolean; dayDone: boolean; grounded: boolean; line: string };

const stamp = () => Date.now();

export function RightNow({
  kiosk,
  board,
  filter,
  right,
  onOpenChild,
}: {
  kiosk: Kiosk;
  board: NowBoard;
  /** A kid picked in the top bar — just their card. */
  filter: string | null;
  /** The "Right now | Schedule" switch. */
  right?: ReactNode;
  onOpenChild: (childId: string) => void;
}) {
  const state = kiosk.state as KioskState;
  const today = serviceDay(state);
  const [pending, setPending] = useState<Record<string, Pending>>({});
  // A finished step waits a few seconds before it's saved, so a wrong tap can be taken back.
  // The map is the truth (timers outlive renders); the state above is what's on screen.
  const book = useRef(new Map<string, { p: Pending; t: number }>());
  const live = useRef(kiosk);
  useEffect(() => {
    live.current = kiosk;
  }, [kiosk]);

  const save = useCallback((p: Pending) => {
    const k = live.current;
    k.completeStep(p.childId, p.step);
    if (p.routineDone) k.bumpStreak(p.childId);
    if (p.grounded && p.dayDone) reportGroundedDayDone(k, p.childId);
  }, []);
  const drop = useCallback((childId: string) => {
    const e = book.current.get(childId);
    if (e) window.clearTimeout(e.t);
    book.current.delete(childId);
    setPending((m) => {
      if (!m[childId]) return m;
      const next = { ...m };
      delete next[childId];
      return next;
    });
    return e?.p ?? null;
  }, []);
  const commit = useCallback(
    (childId: string) => {
      const p = drop(childId);
      if (p) save(p);
    },
    [drop, save],
  );
  // Leaving the board — or the wall itself going to the background — saves whatever is waiting.
  useEffect(() => {
    const b = book.current;
    const settle = () => {
      if (document.visibilityState === "hidden") for (const id of [...b.keys()]) commit(id);
    };
    document.addEventListener("visibilitychange", settle);
    return () => {
      document.removeEventListener("visibilitychange", settle);
      for (const { p, t } of b.values()) {
        window.clearTimeout(t);
        save(p);
      }
      b.clear();
    };
  }, [save, commit]);

  const finish = useCallback(
    (kid: KidNow, step: KioskStep, already: string[]) => {
      const childId = kid.child.id;
      commit(childId); // the one before it is settled now
      const s = live.current.state;
      if (!s) return null;
      const done = [...already, step.id];
      const after = afterStep(s, childId, kid.routine, done);
      const line = !kid.grounded
        ? after.routineDone
          ? doneLine()
          : cheer()
        : after.dayDone
          ? GROUNDED_DAY_DONE
          : after.routineDone
            ? pickLine(GROUNDED_ROUTINE_DONE)
            : pickLine(GROUNDED_STEP[ageBand(kid.child.birthday, serviceDay(s))]);
      const p: Pending = { childId, step, done, ...after, grounded: kid.grounded, line };
      const t = window.setTimeout(() => commit(childId), UNDO_MS);
      book.current.set(childId, { p, t });
      setPending((m) => ({ ...m, [childId]: p }));
      return p;
    },
    [commit],
  );
  const undo = useCallback(
    (childId: string) => {
      drop(childId);
      feedback("undo");
    },
    [drop],
  );
  /** A grown-up's OK'd step is saved right away — no take-backs on a PIN. */
  const finishNow = useCallback(
    (kid: KidNow, step: KioskStep, already: string[]) => {
      const p = finish(kid, step, already);
      if (p) commit(kid.child.id);
      return p;
    },
    [finish, commit],
  );

  const kids = filter && board.kids.some((k) => k.child.id === filter) ? board.kids.filter((k) => k.child.id === filter) : board.kids;
  const rows = kids.map((kid) => {
    const p = pending[kid.child.id] ?? null;
    const saved = state.progress[kid.child.id]?.date === today ? state.progress[kid.child.id].completed : [];
    const done = p && !saved.includes(p.step.id) ? [...saved, p.step.id] : saved;
    return { kid, done, saved, pending: p, plan: stepPlan(kid.steps, done) };
  });
  const allReady = rows.every((r) => r.plan.finished);
  // The clock that matters is the first one to run out among kids with something left.
  const clock = [...(allReady ? rows : rows.filter((r) => !r.plan.finished))].sort((a, b) => a.kid.closesIn - b.kid.closesIn)[0]?.kid;
  const stepsLeft = rows.reduce((n, r) => n + (r.plan.finished ? 0 : r.kid.steps.filter((s) => !r.done.includes(s.id)).length), 0);
  const n = kids.length;

  return (
    <section className="flex h-full min-h-0 flex-col gap-4 px-5 pb-5 pt-4" aria-label="Right now">
      <header className="tide-in shrink-0">
        <div className="flex items-center gap-6">
          <div className="min-w-0 flex-1">
            <h1 key={allReady ? "ready" : "now"} className="tide-in truncate font-display text-[32px] font-extrabold leading-tight tracking-tight text-ktext">
              {allReady ? (n > 1 ? "Everyone's ready!" : `${firstName(kids[0].child.name)} is ready!`) : (board.title ?? "Right now")}
            </h1>
            <p className="mt-1 text-[16px] font-medium leading-none text-kmute">
              {allReady ? "Look at that. Nothing left to do." : stepsLeft === 1 ? "One step to go" : `${stepsLeft} steps to go${n > 1 ? " together" : ""}`}
            </p>
          </div>
          {clock && <TimeLeft minutes={clock.closesIn} until={clock.closesAt} ready={allReady} />}
          {right && <div className="shrink-0">{right}</div>}
        </div>
        {clock && <TideBar left={clock.closesIn} total={clock.windowMin} ready={allReady} />}
      </header>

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
        {rows.map((r, i) => (
          <KidCard
            key={r.kid.child.id}
            index={i}
            dense={n > 4}
            narrow={n >= 4}
            solo={n === 1}
            kiosk={kiosk}
            today={today}
            row={r}
            onFinish={(step) => finish(r.kid, step, r.done)}
            onFinishNow={(step) => finishNow(r.kid, step, r.done)}
            onUndo={() => undo(r.kid.child.id)}
            onOpen={() => onOpenChild(r.kid.child.id)}
          />
        ))}
      </div>
    </section>
  );
}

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
  kiosk,
  today,
  row,
  onFinish,
  onFinishNow,
  onUndo,
  onOpen,
}: {
  index: number;
  dense: boolean;
  /** Four kids or more: no room for every little part at once. */
  narrow: boolean;
  solo: boolean;
  kiosk: Kiosk;
  today: string;
  row: Row;
  onFinish: (step: KioskStep) => Pending | null;
  onFinishNow: (step: KioskStep) => Pending | null;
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
  const allTicks = useSubTicks(today);

  const [leaving, setLeaving] = useState<{ step: KioskStep; n: number } | null>(null);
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
  const points = (state.points[child.id] ?? 0) + (pending && !saved.includes(pending.step.id) ? pending.step.reward_points : 0);

  function complete(step: KioskStep, approved = false) {
    const now = stamp();
    if (done.includes(step.id) || (!approved && now < resting.current)) return;
    if (step.kind === "approval" && state.pinHash && !approved) {
      feedback("tap", fx);
      setGate(step);
      return;
    }
    resting.current = now + REST_MS;
    const p = approved ? onFinishNow(step) : onFinish(step);
    if (!p) return;
    feedback(p.routineDone ? "arrival" : "step-complete", { ...fx, progress: (doneCount + 1) / Math.max(1, total), say: set.readAloud ? p.line : undefined });
    setLeaving({ step, n: now });
    timers.current.push(window.setTimeout(() => setLeaving((l) => (l?.n === now ? null : l)), REST_MS));
    if (set.autoRead && set.readAloud && !p.routineDone) {
      const next = stepPlan(kid.steps, p.done).now;
      if (next) timers.current.push(window.setTimeout(() => speak(spoken(next)), 2200));
    }
  }

  function tick(step: KioskStep, i: number) {
    if (stamp() < resting.current) return;
    const parts = stepOptions(step.substeps).length;
    const cur = allTicks[tickKey(child.id, step.id)] ?? [];
    const next = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
    setSubTicks(today, child.id, step.id, next);
    if (next.length >= parts) complete(step);
    else feedback(cur.includes(i) ? "undo" : "select", fx);
  }

  function undoLast() {
    if (!pending) return;
    if (pending.step.kind === "substep") setSubTicks(today, child.id, pending.step.id, []);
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
            </span>
          </span>
        </Pressable>
        <span className="flex shrink-0 items-center gap-1.5 text-kbeacon">
          <Star className={cn("fill-current", dense ? "h-4 w-4" : "h-5 w-5")} />
          <Rolling value={points} className={cn("font-display font-bold", dense ? "text-[17px]" : "text-[20px]")} />
        </span>
      </div>

      {/* the one thing */}
      <div className="now-stage relative min-h-0 flex-1">
        {listing && !plan.finished ? (
          <StepList kid={kid} done={done} tone={tone} strict={kid.routine.strict_order === true} now={plan.now} onTap={complete} onBack={() => setListing(false)} />
        ) : plan.finished ? (
          <Finished key={plan.treat?.id ?? "done"} kid={kid} treat={plan.treat} tone={tone} delay={leaving ? 900 : 0} onTreat={() => plan.treat && complete(plan.treat)} onOpen={onOpen} />
        ) : plan.now ? (
          <Stage
            key={plan.now.id}
            step={plan.now}
            tone={tone}
            today={today}
            childId={child.id}
            first={kid.routine.type === "first_then"}
            delay={leaving ? 860 : 0}
            ticks={allTicks[tickKey(child.id, plan.now.id)] ?? []}
            dense={dense}
            narrow={narrow}
            sound={set.sound}
            onDone={() => complete(plan.now!)}
            onTick={(i) => tick(plan.now!, i)}
            onSpeak={() => speak(spoken(plan.now!), set.sound)}
          />
        ) : null}

        {/* the step just finished lifts away */}
        {leaving && !set.still && (
          <div key={leaving.n} className="step-out pointer-events-none absolute inset-0 z-10" aria-hidden>
            <div className="now-step">
              <div className="now-words">
                <span className="now-picbtn">
                  <span className="now-pic" style={{ background: memberTint(tone, 26) }}>
                    <span className="now-pic-face opacity-25">
                      <StepPic e={leaving.step.icon} />
                    </span>
                    <DrawCheck className="now-check absolute inset-[20%]" strokeWidth={2.8} />
                    <span className="absolute inset-0">
                      <Confetti count={scaleCount(dense ? 12 : 22, set.intensity)} spread={dense ? 110 : 180} accent={tone} />
                    </span>
                  </span>
                </span>
                <div className="now-text">
                  <p className="now-label font-display font-extrabold tracking-tight text-ktext">{leaving.step.label}</p>
                </div>
              </div>
              <div className="now-ctl">
                <div className="now-go" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* what's next, a way back, and how far along */}
      <footer className={cn("shrink-0", dense && "flex items-center gap-2")}>
        <div className={cn("flex items-center justify-between gap-2", dense ? "order-2" : "min-h-11")}>
          {dense ? null : pending && grounded && leaving == null ? (
            <p key={pending.line} className="tide-in line-clamp-2 min-w-0 text-[15px] font-semibold leading-snug text-kwarn" aria-live="polite">
              {pending.line}
            </p>
          ) : plan.then && !plan.finished && !listing ? (
            <p key={plan.then.id} className="tide-fade flex min-w-0 items-center gap-1.5 text-[15px] font-medium text-kmute">
              Then <StepPic e={plan.then.icon} className="h-[22px] w-[22px] text-[17px]" />
              <span className="min-w-0 truncate font-semibold text-ktext/80">{plan.then.label}</span>
            </p>
          ) : (
            <span />
          )}
          {pending ? (
            <button type="button" onClick={undoLast} className="tide-fade relative flex min-h-11 shrink-0 items-center gap-1.5 overflow-hidden rounded-full bg-kraise px-3.5 text-[14px] font-bold text-ktext">
              <Undo2 className="h-4 w-4" /> Undo
              <span key={pending.step.id} className="undo-drain absolute inset-x-0 bottom-0 h-[3px]" style={{ background: tone, "--undo-ms": `${UNDO_MS}ms` } as CSSProperties} />
            </button>
          ) : null}
        </div>
        {!plan.finished && (
          <button
            type="button"
            onClick={() => {
              feedback("select", fx);
              setListing((v) => !v);
            }}
            aria-label={listing ? "Back to one step" : `All ${total} steps`}
            className={cn("flex min-w-0 items-center gap-2.5", dense ? "h-11 flex-1" : "w-full py-2")}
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
            title="A grown-up's OK?"
            subtitle={`Enter your PIN to finish "${gate.label}".`}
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

/** The step: its picture, its words, and the one button (or the choices, or the little parts). */
function Stage({
  step,
  tone,
  today,
  childId,
  first,
  delay,
  ticks,
  dense,
  narrow,
  sound,
  onDone,
  onTick,
  onSpeak,
}: {
  step: KioskStep;
  tone: string;
  today: string;
  childId: string;
  first: boolean;
  delay: number;
  ticks: number[];
  dense: boolean;
  narrow: boolean;
  sound: boolean;
  onDone: () => void;
  onTick: (i: number) => void;
  onSpeak: () => void;
}) {
  const choices = step.kind === "choice" ? stepOptions(step.choice_options) : [];
  const all = step.kind === "substep" ? stepOptions(step.substeps) : [];
  // Every part ticked but the step itself isn't (the wall reloaded at just the wrong moment, or
  // a grown-up took the step back): the one big button finishes it.
  const parts = all.every((_, i) => ticks.includes(i)) ? [] : all;
  const minutes = stepMinutes(step);
  return (
    <div className="step-in now-step" style={{ animationDelay: `${delay}ms` }}>
      <div className="now-words">
        <StepPicture step={step} tone={tone} id={`${today}:${childId}:${step.id}`} minutes={minutes} sound={sound} small={parts.length > 2 && !narrow} dense={dense} onSpeak={onSpeak} />
        <div className="now-text">
          {step.kind === "together" && (
            <p className="mb-1 inline-flex items-center gap-1.5 text-[14px] font-bold text-kmute">
              <Users className="h-4 w-4" /> With a grown-up
            </p>
          )}
          {first && step.step_type === "first" && <p className="mb-1 text-[14px] font-bold text-kmute">First</p>}
          <h2 className="now-label font-display font-extrabold tracking-tight text-ktext">{step.label}</h2>
          {step.hint && <p className="now-hint font-medium text-kmute">{step.hint}</p>}
        </div>
      </div>

      <div className="now-ctl">
      {choices.length > 0 ? (
        <div className={cn("grid gap-2.5", choices.length === 1 ? "grid-cols-1" : choices.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
          {choices.map((o, i) => (
            <Pressable
              key={i}
              haptics
              onClick={onDone}
              className={cn("now-choice flex items-center justify-center rounded-2xl px-2 font-display font-bold text-ktext", "flex-col", dense ? "gap-0.5" : "gap-1")}
              style={{ background: memberTint(tone, 18), boxShadow: `inset 0 0 0 2px ${memberTint(tone, 50)}` }}
            >
              {o.icon && <StepPic e={o.icon} className={dense ? "h-6 w-6 text-[19px]" : "h-10 w-10 text-[30px]"} />}
              <span className="leading-tight">{o.label}</span>
            </Pressable>
          ))}
        </div>
      ) : parts.length > 0 && narrow ? (
        // A small card shows one little part at a time, in the one big button.
        <Pressable haptics onClick={() => onTick(Math.max(0, parts.findIndex((_, i) => !ticks.includes(i))))} className="now-go flex w-full flex-col items-center justify-center gap-1.5 rounded-[20px] font-display font-extrabold" style={solidFill(tone)}>
          <span key={ticks.length} className="tide-fade leading-none">
            {parts.find((_, i) => !ticks.includes(i))?.label ?? "I did it!"}
          </span>
          <span className="flex gap-1.5" aria-hidden>
            {parts.map((_, i) => (
              <span key={i} className="h-[6px] w-[6px] rounded-full bg-current transition-opacity duration-500" style={{ opacity: ticks.includes(i) ? 1 : 0.35 }} />
            ))}
          </span>
        </Pressable>
      ) : parts.length > 0 ? (
        <div className={cn("now-parts", parts.length > 2 && "grid-cols-2")}>
          {parts.map((o, i) => {
            const on = ticks.includes(i);
            return (
              <Pressable
                key={i}
                haptics
                onClick={() => onTick(i)}
                aria-pressed={on}
                className="now-part flex items-center gap-2.5 rounded-2xl px-3 text-left font-display font-bold text-ktext"
                style={{ background: memberTint(tone, on ? 30 : 13), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, on ? 80 : 32)}` }}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                  style={on ? { background: tone, color: onColor(tone) } : { boxShadow: `inset 0 0 0 2px ${memberTint(tone, 60)}` }}
                >
                  {on && <DrawCheck className="h-4 w-4" strokeWidth={3.6} />}
                </span>
                <span className={cn("min-w-0 leading-tight transition-opacity", on && "opacity-60")}>{o.label}</span>
              </Pressable>
            );
          })}
        </div>
      ) : (
        <Pressable haptics onClick={onDone} className="now-go flex w-full items-center justify-center gap-2.5 rounded-[22px] font-display font-extrabold" style={solidFill(tone)}>
          {step.kind === "approval" ? (
            <>
              <ShieldCheck className="h-[1.1em] w-[1.1em]" strokeWidth={2.4} /> Ask a grown-up
            </>
          ) : (
            "I did it!"
          )}
        </Pressable>
      )}
      </div>
    </div>
  );
}

/** The big button: the kid's own color, lit from above. */
function solidFill(tone: string): CSSProperties {
  return {
    color: onColor(tone),
    background: `linear-gradient(180deg, color-mix(in srgb, ${tone} 88%, #fff), ${tone} 48%, color-mix(in srgb, ${tone} 91%, #000))`,
    boxShadow: `0 14px 28px -16px ${memberTint(tone, 85)}, inset 0 1.5px 0 rgba(255,255,255,.4)`,
  };
}

/* ── The picture, and a timer you can see ─────────────────────────────────── */

/** Timers that are running, by step — they keep going if the board is closed and opened. */
const running = new Map<string, { start: number; ms: number }>();

function StepPicture({
  step,
  tone,
  id,
  minutes,
  sound,
  small,
  dense,
  onSpeak,
}: {
  step: KioskStep;
  tone: string;
  id: string;
  minutes: number | null;
  sound: boolean;
  small: boolean;
  dense: boolean;
  onSpeak: () => void;
}) {
  const [t, setT] = useState<{ start: number; ms: number } | null>(() => running.get(id) ?? null);
  const [left, setLeft] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [img, setImg] = useState(true);
  useEffect(() => {
    if (!t) return;
    const beat = () => {
      const l = t.start + t.ms - Date.now();
      if (l <= 0) {
        running.delete(id);
        setT(null);
        setLeft(null);
        setOver(true);
        if (l > -4000) play("bell", sound, 0.9);
      } else setLeft(Math.ceil(l / 1000));
    };
    beat();
    const iv = window.setInterval(beat, 500);
    return () => window.clearInterval(iv);
  }, [t, id, sound]);
  const start = () => {
    const v = { start: stamp(), ms: (minutes ?? 1) * 60_000 };
    running.set(id, v);
    setOver(false);
    setT(v);
    feedback("select", { sound });
  };
  const photo = step.photo_url && img ? step.photo_url : null;
  return (
    <div className="now-picbtn relative inline-flex flex-col items-center">
      <button
        type="button"
        onClick={onSpeak}
        aria-label={`Hear: ${step.label}`}
        className={cn("now-pic step-float", small && "now-pic--small")}
        style={{ background: `radial-gradient(circle at 50% 34%, ${memberTint(tone, 14)}, ${memberTint(tone, 26)})` }}
      >
        {t && (
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="47" fill="none" stroke={memberTint(tone, 30)} strokeWidth="5" />
            <circle
              cx="50"
              cy="50"
              r="47"
              fill="none"
              stroke={tone}
              strokeWidth="5"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="1"
              style={{ strokeDashoffset: left == null ? 0 : 1 - left / (t.ms / 1000), transition: "stroke-dashoffset 1s linear" }}
            />
          </svg>
        )}
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" draggable={false} onError={() => setImg(false)} className="h-[86%] w-[86%] rounded-full object-cover" />
        ) : (
          <span className="now-pic-face">
            <StepPic e={step.icon} />
          </span>
        )}
        <span className="now-hear" aria-hidden>
          <Volume2 className="h-[46%] w-[46%]" strokeWidth={2.4} />
        </span>
      </button>
      {minutes != null && (
        <button
          type="button"
          onClick={() => {
            if (!t) start();
          }}
          className="now-timer"
          style={{ color: memberInk(tone, 55), boxShadow: `inset 0 0 0 1.5px ${memberTint(tone, 45)}, 0 6px 16px -10px ${memberTint(tone, 80)}` }}
        >
          <Timer className="h-4 w-4" strokeWidth={2.4} />
          {left != null ? (
            <span className="tabular-nums">{left >= 600 ? `${Math.ceil(left / 60)} min left` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</span>
          ) : over ? (
            dense ? "Time!" : "Time! Nice job"
          ) : dense ? (
            `${minutes} min`
          ) : (
            `Start ${minutes} min`
          )}
        </button>
      )}
    </div>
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

function Finished({ kid, treat, tone, delay, onTreat, onOpen }: { kid: KidNow; treat: KioskStep | null; tone: string; delay: number; onTreat: () => void; onOpen: () => void }) {
  return (
    <div className="step-in now-step relative" style={{ animationDelay: `${delay}ms` }}>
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
            {treat ? "Everything else is done. You earned it!" : kid.grounded ? "That's how you show you're ready." : "Everything's finished. Nice work."}
          </p>
        </div>
      </div>
      <div className="now-ctl relative text-center">
        {treat ? (
          <Pressable haptics onClick={onTreat} className="now-go flex w-full items-center justify-center rounded-[22px] font-display font-extrabold" style={solidFill(tone)}>
            Let&apos;s go!
          </Pressable>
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
