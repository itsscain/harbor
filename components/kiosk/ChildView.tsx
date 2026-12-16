"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Cake, Compass, Gift, Heart, Home as HomeIcon, ListChecks, Lock, Moon, Pill, Sprout, Star, Timer as TimerIcon, Volume2, Waves, Activity } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskChild, KioskChore, KioskMedication, KioskRoutine, KioskStep } from "@/lib/kiosk/types";
import { dueDoses } from "@/lib/kiosk/medication";
import { effectiveLevel } from "@/lib/kiosk/skill";
import { MedMoment } from "./MedMoment";
import { todayKey } from "@/lib/kiosk/db";
import { runsToday, withinWindow, windowCountdown, opensAtLabel, formatClock, formatCountdown } from "@/lib/kiosk/calendar";
import { routineForChild, effectiveSchedule } from "@/lib/kiosk/schedule";
import { kidNow, kidSteps, stepPlan } from "@/lib/kiosk/routineDay";
import { trustedNow, tzOf, serviceDay } from "@/lib/kiosk/time";
import { minutesIntoDayInTz } from "@/lib/tz";
import { anyoneFor, choresFor } from "@/lib/kiosk/choreDay";
import { spoken, stepOptions } from "@/lib/kiosk/steps";
import { setSubTicks, tickKey, useSubTicks } from "@/lib/kiosk/subTicks";
import { clockLeft, secondsLeft, stopTimer, useClock, useKidTimers } from "@/lib/kiosk/kidTimer";
import { BedtimeCountdown } from "./BedtimeCountdown";
import { ParentGate } from "./ParentGate";
import { MiniGame } from "./MiniGame";
import { CornerTimer } from "./CornerTimer";
import { Anchor } from "./Anchor";
import { Voyage, voyageSea } from "./Voyage";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { KidList, type KidChoreRow, type KidRoutineRow, type KidStepRow } from "./child/KidList";
import { KidArrived, KidEmpty, KidFinished, KidResting } from "./child/KidMoments";
import { StepLeaving, StepStage, UndoPill } from "./step/StepStage";
import { REST_MS, RUSH_GAP_MS, useStepBook } from "./step/useStepBook";
import { Rolling } from "./fx/Rolling";
import { WallSky } from "./wall/WallSky";
import { childColor, memberTint, memberInk } from "@/lib/kiosk/colors";
import { accentVars } from "@/lib/kiosk/accent";
import { daypartFor } from "@/lib/kiosk/daypart";
import { activeGroundingFor, funPausedFor, groundingJustOver, leftWords, spanWords, stepPaused, stepsToFinish, untilWords } from "@/lib/kiosk/grounding";
import { GroundedPath } from "./child/GroundedPath";
import { timeOffLine, useTimeOff } from "./child/useTimeOff";
import { daysOffFrom } from "@/lib/kiosk/dayOff";
import { effectiveHouseMode, houseModeMeta, readHouseMode } from "@/lib/command";
import { HOUSE_MODE_ICON } from "./HouseModeLayer";
import { nextBirthday } from "@/lib/kiosk/birthday";
import { speak, speakAfter, stopSpeaking, cheer, greetLine, feedback } from "@/lib/kiosk/feedback";
import { ageBand, FOCUS_BACK, FOCUS_ONTIME, FOCUS_PLAN, FOCUS_STILL, GROUNDED_FRUSTRATED, GROUNDED_OPEN, GROUNDED_PAUSED, pickLine } from "@/lib/kiosk/coach";
import { activeStreak } from "@/lib/kiosk/streak";
import { StreakBadge } from "./StreakBadge";
import { AskGrownup } from "./AskGrownup";
import { FEATURES } from "@/lib/features";
import { sensoryOf, intensityOf, scaleCount } from "@/lib/kiosk/motion";
import { firstName } from "@/lib/members";
import { StoreView } from "./StoreView";
import { SlipStrip } from "./slips/SlipStrip";
import { RANK_ICON } from "./voyage/RankMark";
import { VoyageView } from "./voyage/VoyageView";
import { kidStanding } from "@/lib/kiosk/voyage";
import { ColorStrip } from "./slips/ColorWeek";
import { SlipsView } from "./slips/SlipsView";
import { TransitionTimer } from "./TransitionTimer";
import { ChildAvatar } from "./ChildAvatar";
import { ModeSwitch, type WallMode } from "./learn/ModeSwitch";
import { lightLearnBadge, useLearnModule } from "./learn/lazy";
import { KButton, KSheet } from "./ui";
import { KidIntro } from "./tour/KidIntro";
import { kidIntroSeen, markKidIntroSeen } from "@/lib/kiosk/tour";
import { cn } from "@/lib/cn";
import { formatTimeInTz } from "@/lib/tz";
import { earnFact, type PinResume } from "@/lib/kiosk/pinAsk";
import { focusOn, focusTimes } from "@/lib/kiosk/focus";
import { answerClock, finishClock, markStarted, moveRestLeft, startKey, useFocusClocks, useStarted } from "@/lib/kiosk/focusClock";
import { FocusKeep, FocusStart } from "./focus/FocusStart";
import { MoveBreak } from "./focus/MoveBreak";

type Kiosk = ReturnType<typeof useKiosk>;

export function readChildSettings(child: KioskChild) {
  const s = (child.settings ?? {}) as Record<string, unknown>;
  const soundOn = s.sound !== false;
  return {
    // Voice requires BOTH read-aloud AND sound on — "sound off" is a master mute.
    readAloud: s.readAloud !== false && soundOn,
    autoRead: s.autoRead === true,
    sound: soundOn,
    haptics: s.haptics !== false,
    reducedMotion: s.reducedMotion === true,
    theme: typeof s.theme === "string" ? (s.theme as string) : "harbor",
    bedtime: typeof s.bedtime === "string" ? (s.bedtime as string) : null,
    /** Their bedtime on a grounded day, when a grown-up set one (earlier than the usual). */
    groundedBedtime: typeof s.groundedBedtime === "string" && typeof s.bedtime === "string" && s.groundedBedtime < s.bedtime ? (s.groundedBedtime as string) : null,
    sensory: sensoryOf(s.sensory),
    intensity: intensityOf(s.sensory),
  };
}

/** The moment something happened (a helper, so the clock stays out of render). */
const stamp = () => Date.now();

/** While a kid is grounded their whole screen takes this warm amber instead of their color —
 *  they can see at a glance that today is different, without it feeling like a red "no". */
const GROUNDED_COLOR = "#E0A33B";

/** Recent taps on paused fun, per kid — tap bookkeeping for the coach, not screen state. */
const pausedTapLog = new Map<string, number[]>();

/** "HH:MM[:SS]" → minutes since midnight (for time-of-day routine ranking). */
function clockMin(t: string | null | undefined): number {
  if (!t) return 0;
  const [h, m] = t.split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** A chore, dressed as a step so it can go on the big card. */
function choreStep(c: KioskChore): KioskStep {
  return { id: c.id, routine_id: "", order_index: 0, label: c.title, icon: c.icon ?? "🧹", photo_url: null, step_type: "task", reward_points: Math.max(0, c.points), start_time: null, duration_min: null, kind: c.requires_approval ? "approval" : "standard" };
}

type Focus = { k: "step" | "chore"; id: string };

/* ─────────────────────────────────────────────────────────────────────────────
   A KID'S OWN SCREEN — "My Day". One big card with the one thing to do now, the boat that
   sails a little further with every step, and their whole day down the side. On the wall it
   all fits without scrolling; on a small or upright screen it stacks.
   ──────────────────────────────────────────────────────────────────────────── */
export function ChildView({
  kiosk,
  childId,
  onHome,
  onOpenCalm,
  onAnchorActive,
  onLearnActive,
  autoAnchor = false,
  startIn = "day",
  hideHome = false,
  learnAsleepUntil = null,
  ownRibbon = false,
  intro = "auto",
  onIntroDone,
  resume = null,
}: {
  kiosk: Kiosk;
  /** Something of theirs that was waiting for a grown-up's PIN: its pad comes straight back. */
  resume?: PinResume | null;
  /** Their first-time guide: "auto" = once, for a kid who is new to Harbor; "show" = a grown-up
   *  asked for it (the wall's Settings → Show me around). */
  intro?: "auto" | "show";
  onIntroDone?: () => void;
  childId: string;
  onHome: () => void;
  onOpenCalm: () => void;
  /** Signals the shell when Anchor opens/closes (ducks ambient; blocks idle sleep). */
  onAnchorActive?: (active: boolean) => void;
  /** Signals the shell while a Learn lesson is open (the wall stays awake longer). */
  onLearnActive?: (active: boolean) => void;
  /** Open Anchor immediately on mount (parent's "Quick Anchor" from the wall). */
  autoAnchor?: boolean;
  /** Which of the kid's two screens to open on. */
  startIn?: WallMode;
  /** It's the wall's quiet hours and Learn rests with it: when it wakes ("06:30"). */
  learnAsleepUntil?: string | null;
  /** The screen around this one already names the house mode along its top (a room device). */
  ownRibbon?: boolean;
  /** A kid's own room device: there's no family Home to go to, so that button is the
   *  grown-ups' lock instead (it still calls onHome). */
  hideHome?: boolean;
}) {
  const { state } = kiosk;
  const child = state?.snapshot.children.find((c) => c.id === childId);
  const settings = child ? readChildSettings(child) : null;

  // Re-render across midnight so "today" + day-of-week filtering stay correct on an
  // always-on wall. The tick also refreshes the time-of-day routine pick + window state
  // so the wall keeps guiding as the day moves.
  const [dayTick, setDayTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setDayTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const tz = tzOf(state);
  // Family-wide scheduling (P2): a child's wall shows their own routines PLUS shared
  // routines they're assigned to, each through the per-child effective window
  // (override → template → own schedule) so "define once" really applies to everyone.
  const routines = useMemo(() => {
    if (!state || !child) return [];
    // (On a day off — no school, a break — the school-day routines rest and the weekend ones run.)
    const off = { list: daysOffFrom(state.snapshot.household.settings as Record<string, unknown> | null), childId: child.id };
    return state.snapshot.routines
      .filter((r) => {
        if (!r.active || !routineForChild(r, child.id)) return false;
        const eff = effectiveSchedule(r, child.id, state.snapshot);
        return !eff.disabled && runsToday(eff.days_of_week, tz, undefined, off);
      })
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [state, child, tz]);

  // Time-of-day guidance (get in the kid's head): when the child hasn't picked a tab, open
  // on the routine that matters NOW. Priority: an OPEN routine they haven't finished →
  // one to CATCH UP on (window passed, still undone — pick the most recently missed) →
  // the SOONEST upcoming. So the wall never sits on a finished morning at bedtime, nor a
  // not-yet bedtime in the morning. Recomputes each minute via dayTick.
  const smartRoutineId = useMemo(() => {
    void dayTick;
    if (!state || !child || routines.length === 0) return null;
    const now = trustedNow(state);
    const day = serviceDay(state);
    const done = state.progress[child.id]?.date === day ? state.progress[child.id].completed : [];
    // Grounded: paused fun steps don't hold a routine open (lib/kiosk/grounding.ts).
    const funOff = funPausedFor(state.snapshot.groundings, child.id);
    const isDone = (r: KioskRoutine) => {
      const need = stepsToFinish(r, state.snapshot.steps.filter((s) => s.routine_id === r.id), funOff);
      return need.length > 0 && need.every((s) => done.includes(s.id));
    };
    let best: { id: string; rank: number; key: number } | null = null;
    for (const r of routines) {
      const w = effectiveSchedule(r, child.id, state.snapshot);
      const hasWin = !!(w.start_time || w.end_time);
      const open = !hasWin || withinWindow(w, now, tz);
      const wc = hasWin ? windowCountdown(w, now, tz) : { untilOpenMin: null, untilCloseMin: null };
      const finished = isDone(r);
      const startMin = clockMin(w.start_time);
      let rank: number, key: number;
      if (open && !finished && hasWin) { rank = 0; key = startMin; }                   // WINDOWED & open now — the thing to do
      else if (!open && wc.untilOpenMin == null && !finished) { rank = 1; key = 1440 - startMin; } // catch-up (most recently missed)
      else if (open && !finished) { rank = 2; key = startMin; }                        // windowless "anytime" — doable, lower priority than a timed one
      else if (!open && wc.untilOpenMin != null) { rank = 3; key = wc.untilOpenMin; }  // upcoming (soonest)
      else if (open && finished) { rank = 4; key = startMin; }                         // open but done
      else { rank = 5; key = startMin; }                                              // past + done
      if (!best || rank < best.rank || (rank === best.rank && key < best.key)) best = { id: r.id, rank, key };
    }
    return best?.id ?? null;
  }, [state, child, routines, tz, dayTick]);

  const [routineId, setRoutineId] = useState<string | null>(() => (resume?.k === "step" ? (state?.snapshot.steps.find((s) => s.id === resume.stepId)?.routine_id ?? null) : null));
  // A manual tab pick wins; otherwise the time-of-day choice; otherwise the first routine.
  const activeRoutine =
    (routineId ? routines.find((r) => r.id === routineId) : undefined) ??
    routines.find((r) => r.id === smartRoutineId) ??
    routines[0];

  // The PER-CHILD effective window (P2: override → template → own schedule), vs trusted
  // (tamper-resistant) time in the family tz.
  const activeWindow =
    state && child && activeRoutine ? effectiveSchedule(activeRoutine, child.id, state.snapshot) : null;
  const nowWc = state && activeWindow ? windowCountdown(activeWindow, trustedNow(state), tz) : null;
  const hasWindow = !!activeWindow && !!(activeWindow.start_time || activeWindow.end_time);
  const inWindow = !state || !activeWindow || withinWindow(activeWindow, trustedNow(state), tz);
  // The ONLY hard lock is a routine that hasn't OPENED yet (e.g. bedtime at noon) — it's
  // genuinely "not time." A routine whose window has PASSED is NOT locked: the child simply
  // forgot, so Harbor lets them CATCH UP and finish it (the 11am-missed-morning fix) rather
  // than punishing a forgetful kid — routines exist to HELP them do the thing, not gate it.
  const notYetOpen = !!state && hasWindow && !inWindow && !!nowWc && nowWc.untilOpenMin != null;
  const catchUp = !!state && hasWindow && !inWindow && (!nowWc || nowWc.untilOpenMin == null);
  const routineLocked = notYetOpen;
  // No silent no-op (§5–§7): when not-yet-open, Harbor explains WHY — gently, with a live
  // countdown — and offers the calm corner. Recomputes on the 60s dayTick above.
  const lockCountdown = notYetOpen ? nowWc : null;
  const lockOpensAt = activeWindow ? opensAtLabel(activeWindow) : null;
  // A short, warm spoken line for a blocked tap — voiced only if read-aloud is on.
  const lockSpeech = (() => {
    if (!activeRoutine) return "";
    const name = activeRoutine.name;
    if (lockCountdown?.untilOpenMin != null) {
      return `${name} opens in ${formatCountdown(lockCountdown.untilOpenMin)}. Let's come back then!`;
    }
    if (lockOpensAt) return `${name} ${lockOpensAt}. Let's come back then!`;
    return `${name} is resting right now. Let's come back later!`;
  })();
  const closeMin = inWindow && hasWindow && nowWc ? nowWc.untilCloseMin : null;

  const [gameOpen, setGameOpen] = useState(false);
  const [anchorOpen, setAnchorOpen] = useState(autoAnchor);
  // Tell the shell when Anchor is active so it ducks the ambient + never sleeps
  // mid-session (co-regulation completes first — §9.1). Clears on unmount too.
  useEffect(() => {
    onAnchorActive?.(anchorOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorOpen]);
  useEffect(() => () => onAnchorActive?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Harbor Learn: the child flips between "My Day" and "Learn" (tap the switch, or swipe).
  // (At night Learn is asleep: someone already in a lesson may finish it, but nobody starts one.)
  const learnAsleep = !!learnAsleepUntil;
  // Routines come first (each kid's own setting, on unless a grown-up switches it off): while
  // one of their routines has its time open and steps left, nobody STARTS Learn. Someone
  // already in a lesson when a routine opens may finish it.
  const openNow = state && child && (child.settings as Record<string, unknown> | null)?.routinesFirst !== false ? kidNow(state, child) : null;
  const comesFirst = openNow ? (openNow.finished ? (openNow.also[0] ?? null) : openNow.routine) : null;
  const [mode, setMode] = useState<WallMode>(FEATURES.learn && !((learnAsleep || comesFirst) && startIn === "learn") ? startIn : "day");
  const [napNote, setNapNote] = useState(FEATURES.learn && learnAsleep && startIn === "learn");
  const [firstNote, setFirstNote] = useState(FEATURES.learn && !learnAsleep && !!comesFirst && startIn === "learn");
  const [learnBusy, setLearnBusy] = useState(false);
  // Learn's code loads quietly once the wall is idle (or right away on the switch to Learn).
  const learnMod = useLearnModule(FEATURES.learn && mode === "learn");
  useEffect(() => {
    onLearnActive?.(learnBusy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnBusy]);
  useEffect(() => () => onLearnActive?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const swipe = useRef<{ x: number; y: number; t: number; ok: boolean } | null>(null);
  // Reward minigame can be played once per day, only after everything's done.
  const [gamePlayed, setGamePlayed] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return localStorage.getItem(`harbor-game-${childId}`) === todayKey();
    } catch {
      return false;
    }
  });
  const [storeOpen, setStoreOpen] = useState(resume?.k === "reward");
  // Their slips: a band on this screen (only theirs, only here) that opens a page of its own.
  const [slipsOpen, setSlipsOpen] = useState(false);
  const [voyageOpen, setVoyageOpen] = useState(false);
  // Their timer keeps going when its page is closed (the Timer button counts down), and the
  // page comes back by itself when it's over.
  const [timerOpen, setTimerOpen] = useState(false);
  const timer = useKidTimers().get(childId) ?? null;
  const timerNow = useClock(!!timer?.endAt, 500);
  const timerLeft = timer ? secondsLeft(timer, timerNow) : 0;
  const timerOver = !!timer && timerLeft <= 0;
  const [medOpen, setMedOpen] = useState<{ med: KioskMedication; time: string } | null>(null);
  const [levelUp, setLevelUp] = useState<string | null>(null);
  const lastLevelN = useRef(0);
  // Grounded coaching (lib/kiosk/coach.ts): the line on screen after each step.
  const [coachMsg, setCoachMsg] = useState<{ text: string; n: number } | null>(null);
  // A calm, proud independence moment (§4.4) — NOT the points confetti.
  useEffect(() => {
    const lu = state?.lastLevelUp;
    if (!lu || lu.childId !== childId || lu.n === lastLevelN.current) return;
    lastLevelN.current = lu.n;
    const label = state?.snapshot.steps.find((s) => s.id === lu.stepId)?.label ?? "that";
    setLevelUp(label);
    speak("Look at you go", settings?.readAloud ?? false);
    const t = setTimeout(() => setLevelUp(null), 4500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.lastLevelUp?.n, childId]);

  // Honor the per-child "auto-read on open" accessibility setting: speak the
  // routine name once when it opens (not on every render).
  const activeRoutineId = activeRoutine?.id;
  useEffect(() => {
    if (settings?.autoRead && child && activeRoutineId) {
      const r = routines.find((x) => x.id === activeRoutineId);
      if (r) speak("Ready for the day", settings.readAloud);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoutineId]);

  // Harbor greets the child warmly when they open their screen (read-aloud only,
  // and not while an active calm corner is speaking its own plan).
  const openId = child?.id;
  useEffect(() => {
    if (!child || !settings?.readAloud) return;
    const inCorner = (state?.snapshot.corners ?? []).some((c) => c.child_id === child.id && c.status === "active");
    if (inCorner) return;
    // Grounded: say it plainly and point at the way back, instead of the usual hello.
    const grounded = !!state && !!activeGroundingFor(state.snapshot.groundings, child.id, trustedNow(state));
    speak(grounded && state ? GROUNDED_OPEN[ageBand(child.birthday, serviceDay(state))] : greetLine(), settings.readAloud);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);
  // Their first time here (tour/KidIntro): shown once to a kid who's new to Harbor (no stars, no
  // streak, nothing ticked today, so a kid who already knows their screen never gets it), or
  // when a grown-up asks. It waits for the screen to arrive and the hello to be said.
  const [introOpen, setIntroOpen] = useState(false);
  useEffect(() => {
    if (!openId || !state) return;
    if (intro !== "show") {
      if (kidIntroSeen(openId)) return;
      const known = (state.points[openId] ?? 0) > 0 || activeStreak(state.streaks, openId) > 0 || (state.progress[openId]?.completed ?? []).length > 0;
      if (known) {
        markKidIntroSeen(openId);
        return;
      }
    }
    const id = window.setTimeout(
      () => {
        // By itself it only starts with a step on the screen: the big button is the first thing
        // to show, and without it the guide would miss its point (it tries again next time).
        if (intro !== "show" && !document.querySelector(".kiosk-root .kid-card .now-ctl:not([data-start])")) return;
        setIntroOpen(true);
      },
      intro === "show" ? 1200 : 2000,
    );
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, intro]);
  const book = useStepBook(kiosk);
  // ADHD support (lib/kiosk/focus.ts): the step's clock, the routines they've begun today, the
  // whole-day list (it steps aside while a routine is under way) and the move break.
  const clocks = useFocusClocks();
  const startedSet = useStarted();
  const [listOpen, setListOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  useEffect(() => {
    if (!listOpen) return;
    const t = window.setTimeout(() => setListOpen(false), 25_000);
    return () => window.clearTimeout(t);
  }, [listOpen]);
  const today = state ? serviceDay(state) : ""; // family-tz day → matches what completeStep writes
  const ticks = useSubTicks(today);
  // Something tapped in the list goes on the big card; otherwise the card shows what's next.
  const [focus, setFocus] = useState<Focus | null>(null);
  const [leaving, setLeaving] = useState<{ icon: string | null; label: string; points: number; n: number; pet: { mood: "cheer"; k: number } } | null>(null);
  // Waiting for a grown-up's PIN.
  const [approving, setApproving] = useState<{ step?: KioskStep; chore?: KioskChore } | null>(() => {
    if (!state || (resume?.k !== "step" && resume?.k !== "chore")) return null;
    const day = serviceDay(state);
    const ticked = state.progress[childId]?.date === day ? state.progress[childId].completed : [];
    if (resume.k === "step") {
      const step = state.snapshot.steps.find((s) => s.id === resume.stepId);
      return step && !ticked.includes(step.id) ? { step } : null;
    }
    const chore = (state.snapshot.chores ?? []).find((c) => c.id === resume.choreId);
    return chore && !ticked.includes(chore.id) ? { chore } : null;
  });
  const [arrived, setArrived] = useState<{ n: number; title: string } | null>(null);
  const closeArrived = useCallback(() => setArrived(null), []);
  const resting = useRef(0); // until when taps on the card are ignored
  const lastTick = useRef(0); // when they last ticked something (two close together is a rush)
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);
  useEffect(() => {
    if (!focus) return;
    const t = window.setTimeout(() => setFocus(null), 45_000);
    return () => window.clearTimeout(t);
  }, [focus]);

  // Stars for time off a grounding (a family's choice, on the phone's Rewards page): the offer,
  // its PIN pad and the trade (child/useTimeOff). The server decides the trade itself.
  const offerNow = state ? trustedNow(state) : 0;
  const timeOff = useTimeOff(kiosk, child, state && child ? activeGroundingFor(state.snapshot.groundings, child.id, offerNow) : null, offerNow, (r) => {
    feedback(r.ok ? "reward" : "soft-error", { sound: settings?.sound, haptics: settings?.haptics });
    setCoachMsg({ text: timeOffLine(r), n: offerNow });
    window.setTimeout(() => setCoachMsg((c) => (c?.n === offerNow ? null : c)), 4400);
  });
  // (Time off that was waiting for a grown-up: the trade's PIN pad comes back once they're here.)
  const askTimeOff = useRef(timeOff.ask);
  useEffect(() => {
    askTimeOff.current = timeOff.ask;
  });
  useEffect(() => {
    if (resume?.k !== "timeoff") return;
    const t = window.setTimeout(() => askTimeOff.current(), 500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!state || !child || !settings) return null;

  const now = trustedNow(state);
  const name = firstName(child.name);
  const still = settings.reducedMotion;
  const saved = state.progress[child.id]?.date === today ? state.progress[child.id].completed : [];
  // Something just ticked counts right away, though it isn't saved for a few seconds (Undo).
  const pend = book.pending[child.id] ?? null;
  const waiting = pend && !saved.includes(pend.id) ? pend : null;
  const done = waiting ? [...saved, waiting.id] : saved;
  const points = (state.points[child.id] ?? 0) + (waiting?.points ?? 0);

  // Grounded: fun steps are paused (unless this grounding leaves fun on), the screen goes amber,
  // and the coach speaks to the path back as each step gets done.
  // (By the wall's trusted clock, so setting the tablet's own clock ahead can't end it early.)
  const grounding = activeGroundingFor(state.snapshot.groundings, child.id, now);
  const grounded = !!grounding;
  const funOff = !!grounding && grounding.g.pause_fun !== false;
  const groundingOver = grounded ? null : groundingJustOver(state.snapshot.groundings, child.id, now);

  const band = ageBand(child.birthday, today);
  const tone = grounded ? GROUNDED_COLOR : childColor(child);
  // A house mode a grown-up switched on (Homework, Bedtime, Screen-free) rests the games and the
  // store, the way its switch on the phone says it does. Lessons and routines carry on.
  const houseMode = houseModeMeta(effectiveHouseMode(readHouseMode(state.snapshot.household.settings as Record<string, unknown> | null), child.id).mode);
  const playResting = houseMode.hidesPlay;
  // Their birthday gets said, all day.
  const birthday = nextBirthday(child.birthday)?.daysUntil === 0;
  // Grounded, with a "bedtime when grounded": tonight's bedtime, said plainly on their banner —
  // only on a night when their bedtime routine really did move (not the late night after church).
  const bedMoved = grounded && !!settings.groundedBedtime && routines.some((r) => effectiveSchedule(r, child.id, state.snapshot).earlier > 0);
  const earlyBed = bedMoved ? formatClock(settings.groundedBedtime!) : null;

  const due = dueDoses(state, child.id); // §4.3 medication doses due now (calm, separate)
  const level = (s: KioskStep) => effectiveLevel(state, child.id, s); // §4.4 effective skill level
  const corner = (state.snapshot.corners ?? []).find((c) => c.child_id === child.id && c.status === "active") ?? null;
  // Auto-soften (§9.1.3): after a rough Anchor today, run gentler celebration.
  const softenedToday = state.autoSoften?.[child.id] === today;
  // A routine can override the child's sensory intensity for just this routine (§8.2).
  const baseIntensity = activeRoutine?.sensory_intensity ? intensityOf(activeRoutine.sensory_intensity) : settings.intensity;
  const intensity = softenedToday ? Math.min(0.6, baseIntensity) : baseIntensity;
  const fx = { sound: settings.sound, haptics: settings.haptics, intensity };
  const streak = activeStreak(state.streaks, child.id);
  // Their rank on the voyage (lib/voyage.ts): a pill in the top row that opens their own page.
  const stand = kidStanding(state, child.id);
  const RankMark = stand ? RANK_ICON[stand.rank.key] : null;
  // Personalized encouragement from the child's profile (offline; rotates daily).
  const encLines = child.ai_profile?.encouragement ?? [];
  const encouragement = encLines.length ? encLines[Number(today.slice(-2)) % encLines.length] : null;

  const stepsOf = (r: KioskRoutine) => state.snapshot.steps.filter((s) => s.routine_id === r.id).sort((a, b) => a.order_index - b.order_index);
  const firstThen = activeRoutine?.type === "first_then";
  const todo = activeRoutine ? kidSteps(state, child.id, activeRoutine) : [];
  const plan = stepPlan(todo, done);
  const doneCount = todo.filter((s) => done.includes(s.id)).length;

  // Their own chores (everyone-listed + their turn), then "anyone" chores nobody else has taken.
  const ownChores = choresFor(state, child.id);
  const anyChores = anyoneFor(state, child.id);
  const chores: KidChoreRow[] = [...ownChores.map((chore) => ({ chore, anyone: false })), ...anyChores.map((chore) => ({ chore, anyone: true }))].map((c) => ({ ...c, done: done.includes(c.chore.id) }));
  const choresLeft = chores.filter((c) => !c.done).map((c) => c.chore);
  const choresDone = ownChores.filter((c) => done.includes(c.id)).length;

  // Everything for the day finished (routine + chores) → Play Time, unless fun is paused.
  const dayComplete = (todo.length > 0 || chores.length > 0) && choresDone === ownChores.length && (todo.length === 0 || plan.finished);

  // ── What's on the big card ────────────────────────────────────────────────
  const pickedStep = focus?.k === "step" ? todo.find((s) => s.id === focus.id && !done.includes(s.id)) : undefined;
  const pickedChore = focus?.k === "chore" ? choresLeft.find((c) => c.id === focus.id) : undefined;
  // A kid with no routine goes straight to their chores.
  const choreNow = pickedChore ?? (todo.length === 0 ? ownChores.find((c) => !done.includes(c.id)) : undefined);
  const stepNow = choreNow ? null : (pickedStep ?? (routineLocked ? null : plan.now));
  const onCard = choreNow ? choreStep(choreNow) : stepNow;
  const thenNext = !choreNow && !pickedStep ? plan.then : null;

  // ── ADHD support ──────────────────────────────────────────────────────────
  // It times the routine step that's on the card (never a chore, never a routine that's waiting
  // to open or being caught up after its time), once they've begun: "Let's go".
  const guided = focusOn(child);
  const timed = focusTimes(child);
  const focusStep = guided && !corner && !catchUp ? stepNow : null;
  const begun = !guided || !activeRoutine || doneCount > 0 || startedSet.has(startKey(today, child.id, activeRoutine.id));
  const clock = timed && focusStep && begun && clocks.get(child.id)?.stepId === focusStep.id ? (clocks.get(child.id) ?? null) : null;
  // One thing on the screen: the day's list steps aside until they ask for it.
  const solo = !!focusStep && !listOpen;
  const stillGoing = () => {
    if (!answerClock(child.id, stamp())) return;
    feedback("select", fx);
    if (settings.readAloud) speak(FOCUS_STILL);
  };

  // ── Their day, down the side ──────────────────────────────────────────────
  const rows: KidRoutineRow[] = routines
    .map((r) => {
      const w = effectiveSchedule(r, child.id, state.snapshot);
      const timed = !!(w.start_time || w.end_time);
      const opensIn = timed ? windowCountdown(w, now, tz).untilOpenMin : null;
      const openNow = !timed || withinWindow(w, now, tz);
      const need = kidSteps(state, child.id, r);
      const p = stepPlan(need, done);
      const status: KidRoutineRow["status"] = need.length > 0 && p.finished ? "done" : openNow ? "open" : opensIn != null ? "later" : "missed";
      const note =
        status === "done"
          ? "Done"
          : status === "open"
            ? w.end_time
              ? `until ${formatClock(w.end_time)}`
              : "Any time"
            : status === "later"
              ? w.start_time
                ? `at ${formatClock(w.start_time)}`
                : "Later"
              : "You can still finish it";
      const current = r.id === activeRoutine?.id && pickedStep ? pickedStep.id : p.now?.id;
      const steps: KidStepRow[] = stepsOf(r)
        .filter((s) => (r.type === "first_then" ? s.step_type !== "task" : s.step_type === "task"))
        .map((step) => ({ step, state: done.includes(step.id) ? "done" : stepPaused(step, funOff) ? "paused" : step.id === current && status !== "later" ? "now" : "next" }));
      return { row: { routine: r, steps, done: need.filter((s) => done.includes(s.id)).length, total: need.length, status, note }, at: w.start_time ? clockMin(w.start_time) : 1440 };
    })
    .sort((a, b) => a.at - b.at)
    .map((x) => x.row);

  // Grounded: today's whole picture — every routine's steps (paused fun aside) — is the meter for
  // "showing you're ready", and the strip lists what's paused so nothing is a surprise.
  const dayNeed = grounded ? routines.flatMap((r) => stepsToFinish(r, stepsOf(r), funOff)) : [];
  const dayDoneCount = dayNeed.filter((s) => done.includes(s.id)).length;
  const pausedNames = grounding
    ? [
        ...new Set([
          ...(funOff ? routines.flatMap((r) => stepsOf(r).filter((s) => s.is_fun).map((s) => s.label)) : []),
          ...(grounding.g.pause_rewards ? ["Rewards"] : []),
          ...(grounding.g.pause_screen_time ? ["Screen time"] : []),
          ...(grounding.g.privileges_lost ?? []),
        ]),
      ]
    : [];

  // ── Doing things ──────────────────────────────────────────────────────────
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  /** Put a coach line on screen for a moment (read aloud separately, when read-aloud is on). */
  const coach = (text: string, ms = 2800) => {
    const n = stamp();
    setCoachMsg({ text, n });
    setTimeout(() => setCoachMsg((c) => (c?.n === n ? null : c)), ms);
  };
  /** The step that was just done lifts off the card. */
  const lift = (icon: string | null, label: string, pts: number) => {
    const n = stamp();
    setLeaving({ icon, label, points: pts, n, pet: { mood: "cheer", k: n } });
    later(() => setLeaving((l) => (l?.n === n ? null : l)), REST_MS);
  };
  /** A tap that can't count yet always gets an answer — never a dead button. */
  const refused = (step: KioskStep): boolean => {
    // Grounded: a fun step is paused. Three taps in half a minute is frustration talking, so it
    // gets a breath instead of another "not now".
    if (stepPaused(step, funOff)) {
      feedback("soft-error", fx);
      const at = stamp();
      const recent = [...(pausedTapLog.get(child.id) ?? []).filter((t) => at - t < 30_000), at];
      const frustrated = recent.length >= 3;
      pausedTapLog.set(child.id, frustrated ? [] : recent);
      const line = frustrated ? GROUNDED_FRUSTRATED : GROUNDED_PAUSED[band];
      coach(line, 3800);
      if (settings.readAloud) speak(line);
      return true;
    }
    if (routineLocked) {
      feedback("soft-error", fx);
      if (settings.readAloud && lockSpeech) speak(lockSpeech);
      return true;
    }
    // In order (a strict routine, or First → Then): the current one comes first.
    const first = activeRoutine?.strict_order && !firstThen ? plan.now : firstThen && step.step_type === "then" ? todo.find((s) => s.step_type === "first" && !done.includes(s.id)) : null;
    if (first && first.id !== step.id) {
      feedback("soft-error", fx);
      coach(`First: ${first.label}`);
      if (settings.readAloud) speak(`Let's do "${spoken(first)}" first!`);
      return true;
    }
    return false;
  };

  const doStep = (step: KioskStep, approved = false) => {
    if (!activeRoutine || done.includes(step.id) || (!approved && stamp() < resting.current) || refused(step)) return;
    // A grown-up's OK (§8.2) — only when a PIN actually exists (else it's a fake gate).
    if (step.kind === "approval" && state.pinHash && !approved) {
      feedback("tap", fx);
      setApproving({ step });
      return;
    }
    const n = stamp();
    resting.current = n + REST_MS;
    // A second tick this soon is a rush: from the next one the button asks to be held
    // (useStepBook). Say so once, plainly, as it starts.
    const rush = n - lastTick.current < RUSH_GAP_MS && !book.rushing[child.id];
    lastTick.current = n;
    // Pin the routine the moment they start it, so the minute-by-minute time-of-day pick can
    // never yank a mid-task child onto a different routine (a fresh open re-picks).
    if (!routineId) setRoutineId(activeRoutine.id);
    const p = book.finishStep({ child, routine: activeRoutine, grounded }, step, done, approved);
    if (!p) return;
    const arrives = p.routineDone && !plan.finished;
    // ADHD support: what gets said is what they DID — stayed with it, or came back to it.
    const how = guided ? finishClock(child.id, step.id, n) : null;
    const line = how && !grounded && !p.routineDone ? pickLine(how === "back" ? FOCUS_BACK : FOCUS_ONTIME) : p.line;
    feedback(arrives ? "arrival" : "step-complete", { ...fx, progress: (doneCount + 1) / Math.max(1, todo.length), say: settings.readAloud ? line : undefined });
    lift(step.icon, step.label, step.reward_points);
    if (grounded) coach(p.line, arrives ? 4600 : 2800);
    else if (rush && !arrives) coach("Press and hold when it's really done.", 3600);
    else if (how === "back" && !arrives) coach(line, 3600);
    // celebration_style (§8.2): 'calm'/'voyage' keep the finish quiet (the boat coming home is
    // the moment); anything else gets the big one.
    const style = activeRoutine.celebration_style;
    if (arrives && style !== "calm" && style !== "voyage") later(() => setArrived({ n, title: activeRoutine.name }), 1000);
    if ((settings.autoRead || guided) && settings.readAloud && !p.routineDone) {
      // (After the praise has finished, not on top of it.)
      const next = stepPlan(todo, p.done).now;
      if (next) speakAfter(spoken(next), true, 450);
    }
    setFocus(null);
  };

  /** One little part of a step. The ticks stay on this device; finishing the step is what syncs. */
  const tickPart = (step: KioskStep, i: number) => {
    if (stamp() < resting.current || refused(step)) return;
    answerClock(child.id, stamp()); // (a touch on their step answers the bell)
    const cur = ticks[tickKey(child.id, step.id)] ?? [];
    const next = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
    setSubTicks(today, child.id, step.id, next);
    if (next.length >= stepOptions(step.substeps).length) doStep(step);
    else feedback(cur.includes(i) ? "undo" : "select", fx);
  };

  const doChore = (chore: KioskChore, approved = false) => {
    if (done.includes(chore.id) || (!approved && stamp() < resting.current)) return;
    if (chore.requires_approval && state.pinHash && !approved) {
      feedback("tap", fx);
      setApproving({ chore });
      return;
    }
    resting.current = stamp() + REST_MS;
    // Chore-only kids (no routine) earn the day's streak by clearing all their chores.
    const last = todo.length === 0 && ownChores.length > 0 && ownChores.every((c) => c.id === chore.id || done.includes(c.id));
    const pts = Math.max(0, chore.points);
    book.add(
      {
        childId: child.id,
        id: chore.id,
        step: null,
        points: pts,
        done: [...done, chore.id],
        routineDone: false,
        dayDone: false,
        grounded,
        line: "",
        save: (k) => {
          k.completeChore(child.id, chore);
          if (last) k.bumpStreak(child.id);
        },
      },
      approved,
    );
    feedback("chore-complete", { ...fx, say: settings.readAloud ? cheer() : undefined });
    lift(chore.icon ?? "🧹", chore.title, pts);
    setFocus(null);
  };

  const undo = () => {
    if (!waiting) return;
    if (waiting.step?.kind === "substep") setSubTicks(today, child.id, waiting.id, []);
    setLeaving(null);
    setArrived(null);
    resting.current = 0;
    stopSpeaking(); // (the praise, and the next step that was about to be read)
    book.undo(child.id);
  };

  const openPlay = () => {
    // Played counts on OPEN (not close) so it can't be replayed by bailing.
    setGamePlayed(true);
    try {
      localStorage.setItem(`harbor-game-${child.id}`, todayKey());
    } catch {
      /* private mode */
    }
    setGameOpen(true);
  };

  // Per-child accent ramp + CSS vars suffuse the whole view (Visual Spec §2.2); the voyage
  // follows the time of day (§3.5) in the family's time zone.
  const minute = minutesIntoDayInTz(now, tz);
  const daypart = daypartFor(new Date(2020, 0, 1, Math.floor(minute / 60), minute % 60));
  const rootStyle = { ...accentVars(tone), "--tone": tone, "--kid-sea": voyageSea(daypart) } as CSSProperties;

  // ── Harbor Learn: the second screen a child flips to ─────────────────────────
  const learnOn = FEATURES.learn;
  const learn = learnMod;
  const learnView = learnOn && learn ? learn.kidLearnView(state, child) : null;
  const learnBadge = !learnOn
    ? null
    : !learnView
      ? lightLearnBadge(state, child)
      : learnView.assignments.length > 0
        ? learnView.assignments.length
        : learnView.kid.todayCount < learnView.profile.daily_goal
          ? ("dot" as const)
          : null;
  const switchMode = (m: WallMode) => {
    if (m === mode) return;
    if (m === "learn" && learnAsleep) {
      feedback("soft-error", fx);
      setNapNote(true);
      return;
    }
    if (m === "learn" && comesFirst) {
      feedback("soft-error", fx);
      setFirstNote(true);
      return;
    }
    feedback("tab-switch", fx);
    setMode(m);
  };
  // A sideways swipe flips screens too (never mid-lesson, never from a draggable or a scroller).
  const swipeHandlers = learnOn
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          const el = e.target as HTMLElement;
          swipe.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, ok: !el.closest("[data-noswipe], .l-drag, .overflow-x-auto, input, textarea") };
        },
        onPointerUp: (e: React.PointerEvent) => {
          const sw = swipe.current;
          swipe.current = null;
          if (!sw || !sw.ok || learnBusy) return;
          const dx = e.clientX - sw.x;
          const dy = e.clientY - sw.y;
          if (Math.abs(dx) > 110 && Math.abs(dy) < 80 && e.timeStamp - sw.t < 700) switchMode(dx < 0 ? "learn" : "day");
        },
      }
    : {};

  if (learnOn && mode === "learn") {
    const learnTopRow = (
      <div className="relative z-[2] flex items-center justify-between gap-3 px-4 pb-2 pt-3 sm:px-6">
        {hideHome ? (
          <span className="w-12" aria-hidden />
        ) : (
          <button type="button" onClick={onHome} className="kiosk-tap flex h-12 items-center gap-2 rounded-full bg-white/25 px-4 font-display text-[17px] font-bold text-white shadow-[inset_0_2px_0_rgba(0,40,80,0.1)]">
            <HomeIcon className="h-5 w-5" /> Home
          </button>
        )}
        <ModeSwitch mode="learn" onChange={switchMode} tone="light" />
        <span className="flex h-12 items-center gap-1.5 rounded-full bg-white px-4 shadow-[0_3px_0_rgba(0,40,80,0.15)]">
          <Star className="h-5 w-5 fill-[#ffc83d] text-[#e0a21a]" />
          <span key={points} className={cn("font-display text-lg font-extrabold tabular-nums text-[#17324d]", !settings.reducedMotion && "animate-pop")}>
            {points}
          </span>
        </span>
      </div>
    );
    return (
      <div style={rootStyle} {...swipeHandlers}>
        {learn ? (
          <learn.LearnApp kiosk={kiosk} child={child} accent={tone} reduced={still} sound={settings.sound} intensity={intensity} header={learnTopRow} onBusy={setLearnBusy} funPaused={funOff || playResting} funNote={funOff ? undefined : `The Arcade and free sailing are resting during ${houseMode.label.toLowerCase()} time.`} />
        ) : (
          <div className="learn-root relative min-h-dvh">
            {learnTopRow}
            <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 text-white">
              <span className={cn("h-24 w-24", !settings.reducedMotion && "l-bob")}>
                <StepPic e="⛵" className="h-full w-full text-[80px]" />
              </span>
              <span className="font-display text-2xl font-extrabold drop-shadow-[0_2px_0_rgba(0,40,80,0.25)]">Setting sail…</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  const eyebrow: ReactNode = choreNow ? (
    choreNow.points > 0 ? (
      <span className="inline-flex items-center gap-1 text-kbeacon">
        <Star className="h-4 w-4 fill-current" /> {choreNow.points}
      </span>
    ) : null
  ) : !stepNow ? null : firstThen ? (
    stepNow.step_type === "first" ? (
      "First"
    ) : (
      "Then"
    )
  ) : level(stepNow) >= 4 ? (
    <>
      <Compass className="h-4 w-4" /> On your own
    </>
  ) : level(stepNow) === 3 ? (
    "Just a reminder"
  ) : grounded ? (
    <span className="inline-flex items-center gap-1.5 text-kwarn">
      <Sprout className="h-4 w-4" /> This step counts
    </span>
  ) : null;

  const card: ReactNode = corner ? (
    <div className="no-scrollbar absolute inset-0 overflow-y-auto">
      <CornerTimer corner={corner} childName={name} readAloud={settings.readAloud} reducedMotion={still} onBreathe={() => setAnchorOpen(true)} />
    </div>
  ) : focusStep && !begun && activeRoutine ? (
    <FocusStart
      key="start"
      name={activeRoutine.name}
      steps={todo.length}
      until={inWindow && activeWindow?.end_time ? formatClock(activeWindow.end_time) : null}
      tone={tone}
      bell={timed}
      onGo={() => {
        // Pinned from here on, so the time-of-day pick can't move them to another routine.
        if (!routineId) setRoutineId(activeRoutine.id);
        markStarted(today, child.id, activeRoutine.id);
        feedback("navigate-in", fx);
        if (!settings.readAloud) return;
        if (timed) speak(FOCUS_PLAN);
        speakAfter(spoken(focusStep), true, 450);
      }}
    />
  ) : onCard ? (
    <StepStage
      key={onCard.id}
      step={onCard}
      tone={tone}
      clock={choreNow ? null : clock}
      onStill={stillGoing}
      timerId={`${today}:${child.id}:${onCard.id}`}
      eyebrow={eyebrow}
      delay={leaving ? 860 : 0}
      ticks={ticks[tickKey(child.id, onCard.id)] ?? []}
      sound={settings.sound}
      hear={!!choreNow || level(onCard) <= 2}
      hold={!!book.rushing[child.id]}
      onDone={() => (choreNow ? doChore(choreNow) : doStep(onCard))}
      onTick={(i) => tickPart(onCard, i)}
      onSpeak={() => {
        answerClock(child.id, stamp());
        speak(spoken(onCard), settings.sound);
      }}
    />
  ) : routineLocked && activeRoutine && !plan.finished ? (
    <KidResting
      key={`rest-${activeRoutine.id}`}
      tone={tone}
      name={activeRoutine.name}
      when={activeWindow?.start_time ? `Starts at ${formatClock(activeWindow.start_time)}` : null}
      inText={lockCountdown?.untilOpenMin != null ? `in ${longTime(lockCountdown.untilOpenMin)}` : null}
      night={clockMin(activeWindow?.start_time) >= 17 * 60}
      chores={choresLeft}
      onChore={(c) => setFocus({ k: "chore", id: c.id })}
      onSpeak={() => speak(lockSpeech || activeRoutine.name, settings.sound)}
      onCalm={() => setAnchorOpen(true)}
    />
  ) : todo.length === 0 && chores.length === 0 ? (
    <KidEmpty tone={tone} name={name} />
  ) : (
    <KidFinished
      key={plan.treat && !routineLocked ? plan.treat.id : "done"}
      tone={tone}
      delay={leaving ? 900 : 0}
      grounded={grounded}
      treat={routineLocked ? null : plan.treat}
      chores={choresLeft}
      encouragement={encouragement}
      onTreat={() => plan.treat && doStep(plan.treat)}
      onPlay={dayComplete && !gamePlayed && !funOff && !playResting ? openPlay : null}
      onChore={(c) => setFocus({ k: "chore", id: c.id })}
    />
  );

  const skyNote = plan.finished
    ? "All done"
    : routineLocked
      ? activeWindow?.start_time
        ? `at ${formatClock(activeWindow.start_time)}`
        : "Later"
      : `${doneCount} of ${todo.length}${catchUp ? " · catching up" : closeMin != null && closeMin > 0 ? ` · ${closeMin <= 90 ? `${longTime(closeMin)} left` : `until ${formatClock(activeWindow?.end_time ?? "")}`}` : ""}`;
  // How much of the routine's time is still ahead (time you can see).
  const span = activeWindow?.start_time && activeWindow?.end_time ? clockMin(activeWindow.end_time) - clockMin(activeWindow.start_time) : 0;
  const timeLeft = !plan.finished && !routineLocked && closeMin != null && closeMin > 0 && span > 0 ? Math.min(1, closeMin / span) : null;
  // The kid's own boat (with its pet aboard) sails their day, once Learn's code is here.
  const Boat = learn?.SideBoat;
  const boat = Boat && learnView ? <Boat look={learnView.kid.look} size={128} bob={false} still={still} night={daypart === "night" || daypart === "dusk"} petReact={leaving?.pet ?? null} /> : null;

  return (
    <div {...swipeHandlers} className="kid-day" data-still={still || undefined} style={rootStyle}>
      {/* The "world" — recedes (blurs + desaturates) when Anchor opens (§9.1). */}
      <div className={cn("anchor-world kid-frame", anchorOpen && "is-receded")}>
        <WallSky now={now} tz={tz} theme="night" />
        <div className="kid-wash" aria-hidden />

        <header className="kid-top tide-in">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            {hideHome ? (
              <Pressable haptics={settings.haptics} onClick={onHome} aria-label="Grown-up settings" className="kid-pill !w-12 justify-center !px-0 text-kmute">
                <Lock className="h-[18px] w-[18px]" />
              </Pressable>
            ) : (
              <Pressable haptics={settings.haptics} fx="back" sound={settings.sound} intensity={settings.intensity} onClick={onHome} className="kid-pill">
                <HomeIcon className="h-5 w-5" /> <span className="kid-home">Home</span>
              </Pressable>
            )}
            <button type="button" onClick={() => speak(routineLocked && lockSpeech ? lockSpeech : onCard ? spoken(onCard) : "What's next", settings.readAloud)} className="flex min-w-0 items-center gap-3 rounded-full text-left">
              <span className="shrink-0 rounded-full" style={{ boxShadow: `0 0 0 3px ${tone}, 0 0 24px -4px ${tone}` }}>
                <ChildAvatar child={child} size={50} rounded="rounded-full" />
              </span>
              <h1 className="kid-name truncate font-display text-[27px] font-extrabold leading-tight tracking-tight text-ktext">{name}</h1>
            </button>
          </div>
          {learnOn && !(guided && comesFirst) && <ModeSwitch mode="day" onChange={switchMode} tone="dark" badge={learnBadge} />}
          {firstNote && (
            <KSheet
              title={comesFirst ? `${comesFirst.name} comes first` : "Your routine comes first"}
              onClose={() => setFirstNote(false)}
              footer={
                <KButton onClick={() => setFirstNote(false)} className="w-full">
                  OK
                </KButton>
              }
            >
              <div className="flex flex-col items-center gap-4 px-2 pb-2 pt-1 text-center">
                <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-kwater/14 text-kwater">
                  <ListChecks className="h-9 w-9" strokeWidth={2} />
                </span>
                <p className="text-balance text-[20px] font-medium leading-snug text-ktext">Learn opens as soon as it&apos;s finished.</p>
              </div>
            </KSheet>
          )}
          {napNote && (
            <KSheet
              title="Learn is asleep"
              onClose={() => setNapNote(false)}
              footer={
                <KButton onClick={() => setNapNote(false)} className="w-full">
                  OK
                </KButton>
              }
            >
              <div className="flex flex-col items-center gap-4 px-2 pb-2 pt-1 text-center">
                <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-kwater/14 text-kwater">
                  <Moon className="h-9 w-9" strokeWidth={2} />
                </span>
                <p className="text-balance text-[20px] font-medium leading-snug text-ktext">
                  It&apos;s resting for the night, like the boats in the harbor.{learnAsleepUntil ? ` It wakes up at ${formatClock(learnAsleepUntil)}.` : ""}
                </p>
              </div>
            </KSheet>
          )}
          <div className="flex flex-1 items-center justify-end gap-2.5">
            {houseMode.mode !== "normal" && !ownRibbon && <ModePill mode={houseMode} />}
            {birthday && (
              <span className="kid-pill tide-fade !w-12 justify-center !bg-kbeacon/16 !px-0 !text-kbeacon" role="img" aria-label={`Happy birthday, ${name}!`}>
                <Cake className="h-[22px] w-[22px]" strokeWidth={2.3} />
              </span>
            )}
            <AskGrownup kiosk={kiosk} childId={child.id} childName={name} haptics={settings.haptics} sound={settings.sound} />
            {stand && RankMark && (
              <button type="button" onClick={() => setVoyageOpen(true)} className="kid-pill kid-rank kiosk-tap" data-tour="kid-rank" aria-label={`Your rank: ${stand.rank.name}. Open your voyage.`}>
                <RankMark className="h-5 w-5 shrink-0" strokeWidth={2.3} aria-hidden />
                <span className="kid-rank__name">{stand.rank.name}</span>
              </button>
            )}
            <StreakBadge count={streak} compact className="kid-pill kid-streak !bg-beacon/15 !text-beacon" />
            <span className="kid-pill relative" data-tour="kid-stars" aria-label={`${points} stars`}>
              <Star className="h-5 w-5 fill-current text-kbeacon" />
              <Rolling value={points} className="font-display text-[20px] font-bold" />
              {leaving && leaving.points > 0 && !still && (
                <span key={leaving.n} className="animate-floatup pointer-events-none absolute -bottom-7 right-4 font-display text-[19px] font-extrabold text-kbeacon" aria-hidden>
                  +{leaving.points}
                </span>
              )}
            </span>
          </div>
        </header>

        <div className={cn("kid-body", solo && "kid-body--solo")}>
          <main className="kid-main">
            {groundingOver != null && (
              <div className="kid-strip tide-in" style={{ "--strip": "var(--k-good)", "--i": 1 } as CSSProperties} role="status">
                <span className="kid-strip__icon">
                  <Sprout className="h-6 w-6" strokeWidth={2.2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold leading-snug text-ktext">Your grounding is over</span>
                  <span className="block truncate text-[14px] font-medium text-kmute">It ended at {formatTimeInTz(groundingOver, tz)}. Welcome back.</span>
                </span>
              </div>
            )}
            {grounding && (
              <div className="kid-strip kid-strip--stack tide-in" style={{ "--strip": GROUNDED_COLOR, "--i": 1 } as CSSProperties}>
              <button type="button" onClick={() => speak(GROUNDED_OPEN[band])} className="kid-strip__top">
                <span className="kid-strip__icon">
                  <Sprout className="h-6 w-6" strokeWidth={2.2} />
                </span>
                <span className="min-w-0 flex-1">
                  {grounding.endsAt != null ? (
                    // How much longer is the headline; when it ends sits small above it.
                    <>
                      <span className="block truncate text-[14px] font-bold leading-tight text-kwarn">Grounded until {untilWords(grounding.endsAt, now, tz)}</span>
                      <span className="block truncate font-display text-[21px] font-extrabold leading-tight tracking-tight text-ktext">
                        {leftWords(grounding.endsAt, now)} to go
                        {(grounding.g.earned_back_min ?? 0) > 0 && (
                          <span className="ml-2 align-middle font-sans text-[14px] font-bold tracking-normal" style={{ color: memberInk(childColor(child), 55) }}>
                            {spanWords(grounding.g.earned_back_min ?? 0)} earned back
                          </span>
                        )}
                      </span>
                    </>
                  ) : (
                    <span className="block truncate text-[16px] font-bold leading-snug text-ktext">
                      Grounded
                      {!grounding.openEnded && grounding.daysLeft != null && ` · ${grounding.lastDay ? "last day" : `${grounding.daysLeft} days left`}`}
                      <span className="font-medium text-kmute"> — every step shows you&apos;re ready{grounding.g.note ? `. ${grounding.g.note}` : ""}</span>
                    </span>
                  )}
                  {(grounding.openEnded || pausedNames.length > 0 || earlyBed) && (
                    <span className="flex flex-wrap items-center gap-x-3 text-[14px] font-medium text-kmute">
                      {grounding.openEnded && <span className="whitespace-nowrap">A grown-up decides when it ends</span>}
                      {pausedNames.length > 0 && (
                        <span className="flex min-w-0 max-w-full items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">On pause: {pausedNames.join(", ")}</span>
                        </span>
                      )}
                      {earlyBed && <span className="max-w-full truncate font-semibold text-ktext">Bedtime is at {earlyBed} tonight</span>}
                    </span>
                  )}
                </span>
                {dayNeed.length > 0 && (
                  <span className="w-[26%] min-w-[110px] shrink-0">
                    <span className="block whitespace-nowrap text-right text-[14px] font-bold tabular-nums leading-none text-kwarn">
                      {dayDoneCount} of {dayNeed.length} steps
                    </span>
                    <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full" style={{ background: "var(--k-tide-track)" }}>
                      <span className="block h-full origin-left rounded-full" style={{ background: "linear-gradient(90deg,#c98a12,#f6c04a)", transform: `scaleX(${dayDoneCount / dayNeed.length})`, transition: "transform 1200ms var(--ease-tide)" }} />
                    </span>
                  </span>
                )}
                <Volume2 className="h-5 w-5 shrink-0 text-kmute" aria-hidden />
              </button>
              {/* The way back, drawn — and stars for time off, when the family switched that on. */}
              {grounding.endsAt != null && (
                <GroundedPath
                  grounding={grounding}
                  child={child}
                  now={now}
                  tz={tz}
                  strip={GROUNDED_COLOR}
                  points={state.points[child.id] ?? 0}
                  offer={timeOff.offer}
                  needPin={timeOff.needPin}
                  busy={timeOff.busy}
                  onTrade={timeOff.ask}
                />
              )}
              </div>
            )}
            {timeOff.gate}

            {/* Their slips, in one line: what to make right, what's in the bin, a good day. */}
            <SlipStrip state={state} child={child} now={now} tz={tz} tone={tone} sound={settings.sound} readAloud={settings.readAloud} haptics={settings.haptics} onOpen={() => setSlipsOpen(true)} />
            {/* Their week of school colors, when a grown-up keeps their chart. */}
            <ColorStrip state={state} child={child} />

            {/* Medicine time (§4.3) — calm + separate from steps. No points, ever. */}
            {due.map(({ med, time }) => (
              <Pressable key={med.id + time} haptics={settings.haptics} onClick={() => setMedOpen({ med, time })} className="kid-strip tide-in" style={{ "--strip": tone, "--i": 1 } as CSSProperties}>
                <span className="kid-strip__icon">{med.icon ? <StepPic e={med.icon} className="h-7 w-7 text-[22px]" /> : <Pill className="h-6 w-6" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold leading-snug text-ktext">{med.name}</span>
                  <span className="block truncate text-[14px] font-medium text-kmute">Medicine time{med.dose ? ` · ${med.dose}` : ""}</span>
                </span>
                <span className="shrink-0 rounded-full px-4 py-2 text-[15px] font-bold" style={{ background: memberTint(tone, 22), color: "var(--tone-ink)" }}>
                  Open
                </span>
              </Pressable>
            ))}

            <article className="kid-card tide-in" style={{ "--i": 2 } as CSSProperties}>
              {activeRoutine && todo.length >= 2 && !corner && (
                <Voyage
                  total={todo.length}
                  done={plan.finished ? todo.length : doneCount}
                  tone={tone}
                  daypart={daypart}
                  uid={child.id}
                  still={still}
                  boat={boat}
                  title={
                    focusStep && !begun ? null : (
                    <>
                      <p className="truncate font-display text-[23px] font-extrabold leading-tight tracking-tight">{activeRoutine.name}</p>
                      <p className="mt-0.5 truncate text-[15px] font-semibold text-white/85">{skyNote}</p>
                      {timeLeft != null && (
                        <span className="kid-time" aria-hidden>
                          <span style={{ transform: `scaleX(${timeLeft})`, background: closeMin != null && closeMin <= 10 ? "#ffcf70" : undefined }} />
                        </span>
                      )}
                    </>
                    )
                  }
                />
              )}
              <div className="kid-stage">
                {(levelUp || softenedToday) && (
                  <p className="tide-in mx-auto flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-[15px] font-semibold text-ktext" style={{ background: memberTint(tone, 16) }}>
                    {levelUp ? (
                      <>
                        <Compass className="h-4 w-4" /> You&apos;re doing {levelUp} with less help now
                      </>
                    ) : (
                      <>
                        <Moon className="h-4 w-4" /> Taking it easy today
                      </>
                    )}
                  </p>
                )}
                <div className="now-stage relative min-h-0 flex-1">
                  {card}
                  {leaving && !still && <StepLeaving key={leaving.n} icon={leaving.icon} label={leaving.label} tone={tone} count={scaleCount(24, intensity)} spread={200} />}
                </div>
                <footer className="kid-foot">
                  {focusStep && !begun ? (
                    <p key="first" className="tide-fade flex min-w-0 items-center gap-2 text-[16px] font-medium text-kmute">
                      First <StepPic e={focusStep.icon} className="h-[26px] w-[26px] text-[20px]" />
                      <span className="min-w-0 truncate font-semibold text-ktext/85">{focusStep.label}</span>
                    </p>
                  ) : thenNext && onCard ? (
                    <p key={thenNext.id} className="tide-fade flex min-w-0 items-center gap-2 text-[16px] font-medium text-kmute">
                      Then <StepPic e={thenNext.icon} className="h-[26px] w-[26px] text-[20px]" />
                      <span className="min-w-0 truncate font-semibold text-ktext/85">{thenNext.label}</span>
                    </p>
                  ) : pickedStep || pickedChore ? (
                    <button type="button" onClick={() => setFocus(null)} className="tide-fade min-h-11 rounded-full px-1 text-[16px] font-semibold text-kmute">
                      Back to what&apos;s next
                    </button>
                  ) : (
                    <span />
                  )}
                  {waiting && <UndoPill id={waiting.id} tone={tone} onClick={undo} />}
                </footer>
              </div>
            </article>

            <nav className="kid-dock tide-in" data-n={guided ? (focusStep ? 3 : 5) : undefined} style={{ "--i": 4 } as CSSProperties} aria-label="Help and tools">
              {/* The always-there break door (§6). */}
              <DockButton tour="kid-break" icon={Waves} primary haptics={settings.haptics} fx="break" sound={settings.sound} onClick={() => setAnchorOpen(true)}>
                I need a break
              </DockButton>
              {guided && (
                <DockButton
                  icon={Activity}
                  haptics={settings.haptics}
                  sound={settings.sound}
                  onClick={() => {
                    // (A move break is a reset, not a way out: it comes back after a few minutes.)
                    if (moveRestLeft(child.id, stamp()) > 0) {
                      feedback("soft-error", fx);
                      coach("Your next move break is in a few minutes.", 3200);
                      return;
                    }
                    setMoveOpen(true);
                  }}
                >
                  Move
                </DockButton>
              )}
              {focusStep ? (
                // While a routine is under way that's all there is: the store and the rest come back when it's done.
                <DockButton icon={ListChecks} haptics={settings.haptics} sound={settings.sound} onClick={() => setListOpen((v) => !v)}>
                  {listOpen ? "One step" : "My day"}
                </DockButton>
              ) : (
                <>
                  <DockButton icon={Heart} haptics={settings.haptics} sound={settings.sound} onClick={onOpenCalm}>
                    Calm tools
                  </DockButton>
                  <DockButton icon={TimerIcon} haptics={settings.haptics} sound={settings.sound} onClick={() => setTimerOpen(true)}>
                    {timer ? <span className="tabular-nums">{clockLeft(timerLeft)}</span> : "Timer"}
                  </DockButton>
                  <DockButton icon={Gift} haptics={settings.haptics} sound={settings.sound} onClick={() => setStoreOpen(true)}>
                    Store
                  </DockButton>
                </>
              )}
            </nav>
            <FocusKeep on={timed && !!focusStep && begun} day={today} childId={child.id} routineId={activeRoutine?.id ?? null} step={focusStep} closesIn={closeMin} left={Math.max(1, todo.length - doneCount)} />
          </main>

          {!solo && (
          <KidList
            rows={rows}
            open={activeRoutine?.id ?? null}
            tone={tone}
            chores={chores}
            choresDone={choresDone}
            choresTotal={ownChores.length}
            picked={choreNow?.id ?? null}
            onOpen={(id) => {
              if (id === activeRoutine?.id && !focus) return;
              feedback("tab-switch", fx);
              setRoutineId(id);
              setFocus(null);
            }}
            onStep={(step) => {
              if (refused(step)) return;
              feedback("select", fx);
              setFocus(plan.now?.id === step.id ? null : { k: "step", id: step.id });
            }}
            onChore={(c) => {
              feedback("select", fx);
              setFocus({ k: "chore", id: c.id });
            }}
          >
            {settings.bedtime && <BedtimeCountdown bedtime={bedMoved ? settings.groundedBedtime! : settings.bedtime} variant="full" tz={tz} onSpeak={(t) => speak(t, settings.readAloud)} />}
          </KidList>
          )}
        </div>
      </div>

      {/* ── Overlays — siblings of the world, so they stay crisp when it recedes ── */}
      {medOpen && (
        <MedMoment
          med={medOpen.med}
          doseTime={medOpen.time}
          accent={tone}
          verifyPin={kiosk.verifyPin}
          readAloud={settings.readAloud}
          onConfirm={(by) => {
            kiosk.takeMedication(child.id, medOpen.med, medOpen.time, by);
            setMedOpen(null);
          }}
          onClose={() => setMedOpen(null)}
        />
      )}

      {anchorOpen && (
        <Anchor
          childName={child.name}
          accent={tone}
          haptics={settings.haptics}
          readAloud={settings.readAloud}
          reducedMotion={still}
          sound={settings.sound}
          onFeeling={(f) => kiosk.checkIn(child.id, f)}
          onSoften={() => kiosk.softenChild(child.id)}
          onClose={() => setAnchorOpen(false)}
          deviceSecret={kiosk.state?.deviceSecret}
          childId={child.id}
          voiceChat={FEATURES.ai && (child.settings as Record<string, unknown> | null)?.voiceChat === true}
        />
      )}

      {gameOpen && <MiniGame childName={name} sound={settings.sound} haptics={settings.haptics} onClose={() => setGameOpen(false)} />}

      {approving && (
        <ParentGate
          verify={kiosk.verifyPin}
          ask={
            approving.step
              ? {
                  whoId: child.id,
                  lead: `${name} says this is done`,
                  what: approving.step.label,
                  pic: approving.step.icon,
                  icon: "check",
                  facts: [state.snapshot.routines.find((r) => r.id === approving.step?.routine_id)?.name, ...earnFact(approving.step.reward_points)].filter((f): f is string => !!f),
                  does: "Have a look, then enter your PIN.",
                  resume: { k: "step", childId: child.id, stepId: approving.step.id },
                }
              : {
                  whoId: child.id,
                  lead: `${name} says this is done`,
                  what: approving.chore?.title ?? "",
                  pic: approving.chore?.icon,
                  icon: "check",
                  facts: ["Chore", ...earnFact(Math.max(0, approving.chore?.points ?? 0))],
                  does: "Have a look, then enter your PIN.",
                  resume: { k: "chore", childId: child.id, choreId: approving.chore?.id ?? "" },
                }
          }
          face={<ChildAvatar child={child} size={40} rounded="rounded-full" />}
          onSuccess={() => {
            const a = approving;
            setApproving(null);
            if (a.step) doStep(a.step, true);
            else if (a.chore) doChore(a.chore, true);
          }}
          onCancel={() => setApproving(null)}
        />
      )}

      {coachMsg && (
        <div className="pointer-events-none fixed inset-x-0 bottom-8 z-50 flex justify-center px-6" aria-live="polite">
          <p
            key={coachMsg.n}
            className="coach-line max-w-2xl rounded-[24px] px-7 py-4 text-center font-display text-[22px] font-bold leading-snug text-[#2b1b02]"
            style={{ background: "linear-gradient(180deg,#f8cd70,#e6ae4a)", boxShadow: "0 0 50px -10px rgba(224,163,59,.7), 0 24px 44px -18px rgba(0,0,0,.6)" }}
          >
            {coachMsg.text}
          </p>
        </div>
      )}

      {arrived && <KidArrived key={arrived.n} child={child} title={arrived.title} stars={points} tone={tone} count={scaleCount(52, intensity)} still={still} onClose={closeArrived} />}

      {/* Their first time here: four short things, lit one at a time. Never over something else. */}
      {moveOpen && (
        <MoveBreak
          childId={child.id}
          tone={tone}
          sound={settings.sound}
          readAloud={settings.readAloud}
          calmOnly={minute >= 18 * 60 || houseMode.mode === "bedtime" || houseMode.mode === "quiet"}
          back={focusStep?.label ?? null}
          backSay={focusStep ? spoken(focusStep) : null}
          onClose={() => setMoveOpen(false)}
        />
      )}

      {introOpen && !anchorOpen && !storeOpen && !slipsOpen && !gameOpen && !timerOpen && !medOpen && !approving && !arrived && !firstNote && !napNote && !corner && !moveOpen && (
        <KidIntro
          name={name}
          tone={tone}
          sound={settings.sound}
          onDone={() => {
            markKidIntroSeen(child.id);
            setIntroOpen(false);
            onIntroDone?.();
          }}
        />
      )}

      {storeOpen && <StoreView kiosk={kiosk} childId={child.id} tone={tone} settings={settings} resting={playResting || houseMode.pausesRewards ? houseMode.label : null} resumeItemId={resume?.k === "reward" ? resume.itemId : null} onClose={() => setStoreOpen(false)} />}
      {slipsOpen && <SlipsView kiosk={kiosk} child={child} tone={childColor(child)} settings={settings} band={band} onClose={() => setSlipsOpen(false)} />}
      {voyageOpen && <VoyageView kiosk={kiosk} child={child} tone={childColor(child)} readAloud={settings.readAloud} onClose={() => setVoyageOpen(false)} />}
      {(timerOpen || timerOver) && (
        <TransitionTimer
          kid={child.id}
          tone={tone}
          haptics={settings.haptics}
          sound={settings.sound}
          onClose={() => {
            if (timerOver) stopTimer(child.id);
            setTimerOpen(false);
          }}
        />
      )}
    </div>
  );
}

/** A quiet, big-enough button along the bottom of a kid's screen. */
/** The house mode a grown-up switched on, in the kid's top row. */
function ModePill({ mode }: { mode: ReturnType<typeof houseModeMeta> }) {
  const Icon = HOUSE_MODE_ICON[mode.mode];
  return (
    <span className="kid-pill tide-fade" role="status" aria-label={mode.wallLine} style={{ background: `color-mix(in srgb, ${mode.tint} 22%, transparent)`, boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${mode.tint} 46%, transparent)` }}>
      <Icon className="h-5 w-5" strokeWidth={2.3} />
      <span className="kid-home">{mode.label}</span>
    </span>
  );
}

function DockButton({ icon: Icon, primary = false, tour, children, ...press }: { icon: LucideIcon; primary?: boolean; tour?: string; children: ReactNode; haptics: boolean; sound: boolean; fx?: "break"; onClick: () => void }) {
  return (
    <Pressable {...press} data-tour={tour} className={cn("kid-dock__btn", primary && "kid-dock__btn--primary")}>
      <Icon className="h-[22px] w-[22px] shrink-0" strokeWidth={2.2} />
      <span className="truncate">{children}</span>
    </Pressable>
  );
}

/** "20 min", "3 hr 12 min". */
function longTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} hr` : null, m || !h ? `${m} min` : null].filter(Boolean).join(" ");
}
