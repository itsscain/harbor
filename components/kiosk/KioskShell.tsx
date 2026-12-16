"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bell, Compass, RefreshCw, RotateCcw, LogOut, Sailboat, Star, Heart, Clock, Ticket, Wrench } from "lucide-react";
import { VoiceDebug } from "./VoiceDebug";
import { VersionLine } from "./VersionLine";
import { IdentifyFlash } from "./IdentifyFlash";
import { HouseModeLayer, HOUSE_MODE_ICON } from "./HouseModeLayer";
import { houseModeMeta, readHouseMode } from "@/lib/command";
import { WallCommandLayer } from "./WallCommandLayer";
import type { useKiosk } from "./useKiosk";
import { ChildView } from "./ChildView";
import { ParentView } from "./ParentView";
import { CalendarView } from "./CalendarView";
import { ListsView } from "./ListsView";
import { MealsView } from "./MealsView";
import { PhotosView } from "./PhotosView";
import { ChoresView } from "./ChoresBoard";
import { CalmCorner } from "./CalmCorner";
import { ParentGate } from "./ParentGate";
import { VoiceButton } from "./VoiceButton";
import { HouseRules } from "./HouseRules";
import { SlipLog } from "./slips/SlipLog";
import { KButton, KSegmented, KSheet } from "./ui";
import { moveScreens } from "./fx/transition";
import { RestLayer, RestScreen } from "./rest/RestScreen";
import { SleepScreen } from "./rest/SleepScreen";
import { useLinger } from "./rest/useLinger";
import { WALL_TABS, WallRail, type WallTab } from "./wall/WallRail";
import { WallSky } from "./wall/WallSky";
import { WallTopBar } from "./wall/WallTopBar";
import { HouseTiles, TodayView, type TodayMode } from "./wall/TodayView";
import { KidsView } from "./wall/KidsView";
import { KidTimers, RailTimers } from "./wall/KidTimers";
import { useNow } from "./wall/useNow";
import { childColor } from "@/lib/kiosk/colors";
import { intensityOf } from "@/lib/kiosk/motion";
import { feedback, setFxDefaults } from "@/lib/kiosk/feedback";
import { nowBoard } from "@/lib/kiosk/routineDay";
import { openPersonRoutines } from "@/lib/kiosk/personDay";
import { serviceDay, tzOf } from "@/lib/kiosk/time";
import { setWallPrefs, useWallPrefs, type WallMotion } from "@/lib/kiosk/wallPrefs";
import { effectiveAppearance, wallThemeAt, type WallTheme } from "@/lib/kiosk/appearance";
import { toMembers, memberMap, type Member } from "@/lib/members";
import { minutesIntoDayInTz } from "@/lib/tz";
import { FEATURES } from "@/lib/features";
import { forgetPhotosExcept } from "@/lib/kiosk/media";
import { cn } from "@/lib/cn";
import { resumeRestOnce, useAutoUpdate } from "@/lib/kiosk/autoUpdate";
import { useKidTimers } from "@/lib/kiosk/kidTimer";
import { WallTour, wallTourSteps } from "./tour/WallTour";
import { wallTourDone, wallTourWaiting } from "@/lib/kiosk/tour";
import { ASK_HOLDS_MS, askPadOpen, dropWaiting, SETTINGS_ASK, type PinResume, type WaitingAsk } from "@/lib/kiosk/pinAsk";
import { WaitingAsks } from "./wall/WaitingAsks";
import { RankUpLayer } from "./voyage/RankUp";
import { useFocusWatch } from "./focus/useFocusWatch";
import { useVoiceHealthReport } from "@/lib/kiosk/voiceHealth";

/** Whether `nowMs` falls in quiet hours, in the FAMILY time zone (handles overnight). */
function inQuietHours(start: string | undefined, end: string | undefined, nowMs: number, tz: string): boolean {
  if (!start || !end) return false;
  const cur = minutesIntoDayInTz(nowMs, tz);
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  if (s === e) return false;
  return s < e ? cur >= s && cur < e : cur >= s || cur < e; // handles overnight
}

/** A grown-up at the wall can pin its look (Settings, behind the PIN) — kept on this device only. */
const LOOK_KEY = "harbor-wall-look";
type Look = "auto" | "day" | "night";
function readLook(): Look {
  try {
    const v = localStorage.getItem(LOOK_KEY);
    return v === "day" || v === "night" ? v : "auto";
  } catch {
    return "auto";
  }
}

type Kiosk = ReturnType<typeof useKiosk>;
export type WallView =
  | { k: "wall"; tab: WallTab }
  | { k: "child"; id: string; anchor?: boolean; learn?: boolean }
  | { k: "parent"; id: string };

const HOME: WallView = { k: "wall", tab: "today" };

/** The wall (Harbor 3): a family organizer with a left rail — Today, Calendar, Chores,
 *  Lists, Kids — bright by day and dark at night. Each kid's own world (My Day + Learn)
 *  and each grown-up's routine open full-screen from Today or Kids. */
export function KioskShell({
  kiosk,
  initialView,
  forceTheme,
  initialTour,
  initialIntro,
}: {
  kiosk: Kiosk;
  /** Dev mocks only — open on a given screen / pin the look. */
  initialView?: WallView;
  forceTheme?: WallTheme;
  /** Dev mocks only — start the look around / a kid's first-time guide. */
  initialTour?: "offer" | "replay";
  initialIntro?: string;
}) {
  const { state } = kiosk;
  const [view, setView] = useState<WallView>(initialView ?? HOME);
  const [filter, setFilter] = useState<string | null>(null);
  const [calmOpen, setCalmOpen] = useState(false);
  const [houseRulesOpen, setHouseRulesOpen] = useState(false);
  const [slipFor, setSlipFor] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  const [menu, setMenu] = useState(false);
  // (After a release loaded itself while the wall was resting, it comes straight back to rest.)
  const [asleep, setAsleep] = useState(() => resumeRestOnce());
  const [manualSleep, setManualSleep] = useState(false);
  const [look, setLook] = useState<Look>("auto");
  // True while a child's Anchor session is open — ducks the ambient depth layers and
  // blocks idle sleep so co-regulation is never interrupted (§9.1).
  const [anchorActive, setAnchorActive] = useState(false);
  // True while a Harbor Learn lesson is open — the wall waits much longer before resting, so a
  // child thinking over a puzzle is never yanked back to Home.
  const [learnActive, setLearnActive] = useState(false);
  // Today shows the routine board while a routine is open; a tap flips it to the schedule.
  const [todayMode, setTodayMode] = useState<TodayMode>("now");
  // The look around (components/kiosk/tour): offered once on a tablet that was just connected,
  // replayed from Settings. `introFor` = a kid whose first-time guide a grown-up asked to see.
  const [tour, setTour] = useState<"offer" | "replay" | null>(() => initialTour ?? (wallTourWaiting() ? "offer" : null));
  const [introFor, setIntroFor] = useState<string | null>(initialIntro ?? null);
  // An ask that was waiting for a grown-up (wall/WaitingAsks): its screen opens with the PIN pad up.
  const [resume, setResume] = useState<PinResume | null>(null);
  const prefs = useWallPrefs();
  const lastActivity = useRef(0); // stamped when the idle watcher starts
  const lastTab = useRef<WallTab>(initialView?.k === "wall" ? initialView.tab : "today");
  const now = useNow(30_000);

  useEffect(() => {
    // The device-local look lives in localStorage (client-only), so read it after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLook(readLook());
  }, []);

  const snap = state?.snapshot;
  const settings = (snap?.household.settings ?? {}) as Record<string, unknown>;
  const tz = tzOf(state);
  // Device Management D2 — this device's own settings override the household defaults for
  // sleep/quiet hours, so a bedroom Outpost can sleep earlier than the kitchen Wall.
  const eff = { ...settings, ...(kiosk.deviceSettings ?? {}) } as Record<string, unknown>;
  const idleMs = ((eff.idleSeconds as number) || 120) * 1000;
  const screensaverOn = eff.screensaver !== false;
  const quietStart = eff.quietStart as string | undefined;
  const quietEnd = eff.quietEnd as string | undefined;
  const photos =
    (settings.homePhotos as string[] | undefined)?.length
      ? (settings.homePhotos as string[])
      : typeof settings.homePhotoUrl === "string" && settings.homePhotoUrl
        ? [settings.homePhotoUrl as string]
        : [];
  // The photo frame: the family's wall photos, favorites first, newest next (bounded).
  const framePhotoIds = (snap?.photos ?? [])
    .filter((p) => p.show_on_wall && !p.deleted_at)
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.taken_at ?? b.created_at).localeCompare(a.taken_at ?? a.created_at))
    .slice(0, 40)
    .map((p) => p.id);
  // Photos removed on a phone (or taken off the wall) leave this wall's disk too. Only once the
  // wall really has the family's photo list — a snapshot without one never clears anything.
  const wallPhotoKey = Array.isArray(snap?.photos)
    ? snap.photos
        .filter((p) => p.show_on_wall && !p.deleted_at)
        .map((p) => p.id)
        .sort()
        .join(",")
    : null;
  useEffect(() => {
    if (wallPhotoKey === null) return;
    void forgetPhotosExcept(wallPhotoKey ? wallPhotoKey.split(",") : []);
  }, [wallPhotoKey]);
  const quietConfigured = Boolean(quietStart && quietEnd);
  const sleepEnabled = screensaverOn || quietConfigured;
  const quietNow = inQuietHours(quietStart, quietEnd, now, tz);

  // Harbor 3 — bright by day, dark at night. A child's world is always night (its own
  // deep-water design); the organizer follows the family's schedule (or this wall's pin).
  const appearance = effectiveAppearance(settings, kiosk.deviceSettings);
  const scheduled: WallTheme = forceTheme ?? (look !== "auto" ? look : wallThemeAt(appearance, now, tz));
  // A kid's world is always the harbor at night; everything else follows the house's day and night.
  const kidWorld = view.k === "child";
  const theme: WallTheme = kidWorld ? "night" : scheduled;
  // Before paint, so moving into a kid's world never shows a frame of the wrong colors.
  useLayoutEffect(() => {
    document.querySelector(".kiosk-root")?.setAttribute("data-wall", theme);
  }, [theme]);
  useEffect(
    () => () => {
      document.querySelector(".kiosk-root")?.removeAttribute("data-wall");
    },
    [],
  );

  const members = useMemo(() => (snap ? toMembers(snap) : []), [snap]);
  const byId = useMemo(() => memberMap(members), [members]);

  // Feedback System defaults (§3.6) for hub-level events (nav, tabs): this device's
  // sound/haptics toggle + sensory intensity, muted during quiet hours. Child-scoped
  // events (completions) pass the child's own settings to override these.
  const fxSound = eff.sound !== false;
  const fxHaptics = eff.haptics !== false;
  const fxIntensity = intensityOf(eff.sensory);
  useEffect(() => {
    setFxDefaults({ sound: fxSound, haptics: fxHaptics, intensity: fxIntensity, quiet: quietNow });
  }, [fxSound, fxHaptics, fxIntensity, quietNow]);

  // If the open child/person was removed via sync, fall back to Today; drop a stale filter.
  useEffect(() => {
    if (!snap) return;
    const gone =
      (view.k === "child" && !snap.children.some((c) => c.id === view.id)) ||
      (view.k === "parent" && !(snap.people ?? []).some((p) => p.id === view.id));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (gone) setView(HOME);
  }, [view, snap]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (filter && !byId.has(filter)) setFilter(null);
  }, [filter, byId]);

  // ── Right now ──────────────────────────────────────────────────────────────
  // While a routine's time is open and someone still has a step to do, Today is the routine
  // board — and the wall stays lit on it instead of drifting off to photos or sleep.
  const board = state ? nowBoard(state) : null;
  const boardLive = !!board?.live;
  // A newer release loads itself, but only while the wall is resting and nothing is in progress.
  const runningTimers = useKidTimers();
  useAutoUpdate({ resting: asleep || manualSleep, busy: anchorActive || learnActive || boardLive || runningTimers.size > 0 || !!tour });
  const dayKey = state ? serviceDay(state) : "";
  const unfinished = board ? board.kids.filter((k) => !k.finished) : [];
  // (A grown-up's routine opening wakes the wall and rings the same soft bell.)
  const openIds = [...unfinished.map((k) => `${k.child.id}:${k.routine.id}`), ...(state ? openPersonRoutines(state, now) : [])].map((x) => `${dayKey}:${x}`).join("|");
  // Ten minutes left, then two: one soft bell each, however many kids are still going.
  const soonest = [...unfinished].sort((a, b) => a.closesIn - b.closesIn)[0];
  const lastCall = soonest && soonest.closesIn <= 10 ? `${dayKey}:${soonest.closesAt}:${soonest.closesIn <= 2 ? 2 : 10}` : null;
  const opened = useRef<Set<string> | null>(null);
  const rung = useRef(new Set<string>());
  const busy = useRef(false);
  useEffect(() => {
    busy.current = anchorActive || learnActive;
  }, [anchorActive, learnActive]);
  useEffect(() => {
    const ids = openIds ? openIds.split("|") : [];
    if (!opened.current) {
      opened.current = new Set(ids); // already going when the wall started: nothing "just opened"
      return;
    }
    const seen = opened.current;
    const fresh = ids.filter((x) => !seen.has(x));
    if (fresh.length === 0) return;
    fresh.forEach((x) => seen.add(x));
    // A routine just started: the wall wakes up and shows it (unless someone's using it now).
    if (!busy.current && Date.now() - lastActivity.current > 25_000) {
      lastActivity.current = Date.now();
      lastTab.current = "today";
      setAsleep(false);
      setManualSleep(false);
      setView(HOME);
      setFilter(null);
    }
    setTodayMode("now");
    if (prefs.bells) feedback("window-open");
  }, [openIds, prefs.bells]);
  useEffect(() => {
    if (!lastCall || rung.current.has(lastCall)) return;
    rung.current.add(lastCall);
    // (Not when the wall has only just started — `lastActivity` isn't stamped yet.)
    if (prefs.bells && lastActivity.current) feedback("time-soon");
  }, [lastCall, prefs.bells]);

  // Idle → return to Today and show the screensaver / sleep mode. Any input wakes it.
  useEffect(() => {
    if (!sleepEnabled && !boardLive) return;
    if (!lastActivity.current) lastActivity.current = Date.now();
    const onActivity = (e: Event) => {
      lastActivity.current = Date.now();
      // (The sleep screen's own button, ocean sounds, doesn't wake the wall.)
      if (asleep && !(e.target instanceof Element && e.target.closest("[data-stay-resting]"))) setAsleep(false);
    };
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    window.addEventListener("touchstart", onActivity, { passive: true });
    const id = window.setInterval(() => {
      // (A PIN pad with a kid's ask on it holds the wall a while: they've gone to find a grown-up.)
      const idle = Date.now() - lastActivity.current > (learnActive ? Math.max(idleMs, 10 * 60_000) : askPadOpen() ? Math.max(idleMs, ASK_HOLDS_MS) : idleMs);
      // Never sleep mid-Anchor — co-regulation completes first (§9.1).
      if (anchorActive || !idle) return;
      // Only "sleep" when something will actually render (screensaver on, or in
      // quiet hours), so we never blank to nothing. A live routine board never sleeps.
      const rest = !boardLive && (screensaverOn || inQuietHours(quietStart, quietEnd, Date.now(), tz));
      if (!rest && !boardLive) return;
      if (rest) setAsleep(true);
      lastTab.current = "today";
      setView(HOME);
      setTodayMode(boardLive ? "now" : "schedule");
      setFilter(null);
      setCalmOpen(false);
      setHouseRulesOpen(false);
      setSlipFor(null);
      setMenu(false);
      setGate(false);
      // (A look around nobody is following steps aside. An offer nobody answered waits: it's
      // there again when the wall wakes.)
      setTour((t) => (t === "offer" ? t : null));
      setIntroFor(null);
      setResume(null);
    }, 5000);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("touchstart", onActivity);
    };
  }, [sleepEnabled, idleMs, asleep, anchorActive, learnActive, screensaverOn, quietStart, quietEnd, tz, boardLive]);

  const [tabFrom, setTabFrom] = useState<"above" | "below" | null>(null);
  const goTab = useCallback((tab: WallTab) => {
    const was = WALL_TABS.findIndex((t) => t.key === lastTab.current);
    const now = WALL_TABS.findIndex((t) => t.key === tab);
    setTabFrom(was === now ? null : now > was ? "below" : "above");
    lastTab.current = tab;
    setView({ k: "wall", tab });
  }, []);
  // A kid's world opens out of the face that was tapped, like a porthole, and closes the same way.
  const goBack = useCallback(
    () =>
      moveScreens("close", () => {
        setResume(null);
        setView({ k: "wall", tab: lastTab.current });
      }),
    [],
  );
  const openMember = useCallback((m: Member) => {
    moveScreens("open", () => setView(m.kind === "child" ? { k: "child", id: m.id } : { k: "parent", id: m.id }));
  }, []);
  const openLearn = useCallback((id: string) => moveScreens("open", () => setView({ k: "child", id, learn: true })), []);
  const openKid = useCallback((id: string) => moveScreens("open", () => setView({ k: "child", id })), []);
  const chooseLook = useCallback((l: Look) => {
    setLook(l);
    try {
      if (l === "auto") localStorage.removeItem(LOOK_KEY);
      else localStorage.setItem(LOOK_KEY, l);
    } catch {
      /* private mode — the choice lasts until reload */
    }
  }, []);

  // At rest: asleep in quiet hours (or when someone pressed Sleep), otherwise photos or the harbor.
  // It lingers a moment as it fades, so the touch that wakes the wall can't land on what's under it.
  // How the voice is doing on this screen, told to the server (nobody can hear a family's tablet from afar).
  useVoiceHealthReport(kiosk.state?.deviceSecret);
  // ADHD support: the bell that calls a kid back to their step, whatever the wall is showing.
  // (A resting wall wakes for it, on that kid's own screen unless the routine board is up.)
  useFocusWatch(kiosk, {
    quiet: quietNow,
    hush: anchorActive || calmOpen,
    onRing: (id) => {
      if (!asleep || manualSleep) return;
      lastActivity.current = Date.now();
      setAsleep(false);
      if (!boardLive) setView({ k: "child", id });
    },
  });
  const rest = useLinger<"sleep" | "rest">(manualSleep || (asleep && quietNow) ? "sleep" : asleep && screensaverOn ? "rest" : null, 650);
  const wake = useCallback(() => {
    setAsleep(false);
    setManualSleep(false);
  }, []);
  // A note or a cheer from a phone is no use behind the photo frame: the wall wakes to show it.
  const wakeForPop = useCallback(() => {
    lastActivity.current = Date.now();
    setAsleep(false);
  }, []);

  if (!state || !snap) return null;

  const children = snap.children;
  const slipChild = slipFor ? (children.find((c) => c.id === slipFor) ?? null) : null;
  // (Re-read each time the clock ticks, so a mode that was set "for an hour" ends on its own.)
  const houseMode = houseModeMeta(readHouseMode(settings, new Date(now)).mode);
  // A household of one grown-up (a grandparent's own wall): Today IS their day.
  const solo = children.length === 0 && members.length === 1 && members[0].kind === "person" ? members[0] : null;
  // Resolve a child for calm-corner check-ins (the active child, else the first).
  const activeChildId = view.k === "child" ? view.id : children[0]?.id ?? "";
  const activeChild = view.k === "child" ? children.find((c) => c.id === view.id) : null;
  const weather = settings.weather as { lat?: number; lon?: number; label?: string } | undefined;
  const groceriesLeft = (snap.list_items ?? []).filter((i) => i.list_kind === "grocery" && !i.checked).length;
  const hour = Math.floor(minutesIntoDayInTz(now, tz) / 60);
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const tab = view.k === "wall" ? view.tab : null;

  return (
    <div className="min-h-full">
      <div key={scheduled} aria-hidden className="wall-theme-veil" />
      {!kidWorld && <WallSky now={now} tz={tz} theme={scheduled} />}
      <IdentifyFlash at={kiosk.identifyAt} name={kiosk.deviceLabel} />
      {/* Parent Power — House Modes + live command pops from the phone. */}
      <HouseModeLayer settings={settings} ribbon={false} />
      <WallCommandLayer kiosk={kiosk} onStartCalm={() => setCalmOpen(true)} onPop={wakeForPop} />
      {/* A kid's new rank, said once (it waits while the wall rests or someone is calming down). */}
      <RankUpLayer kiosk={kiosk} hold={!!rest.shown || anchorActive || calmOpen} quiet={quietNow} />

      <div className="relative z-10">
        {/* Clock-suspect flag (§1.2) — calm, parent-facing, never alarming. */}
        {state.clockSuspect && !asleep && (
          <div className="fixed inset-x-0 top-0 z-[25] flex items-center justify-center gap-2 bg-amber-400/15 px-4 py-2 text-center text-sm font-medium text-kwarn backdrop-blur">
            <Clock className="h-4 w-4 shrink-0" /> The wall&apos;s clock changed — reconnecting to keep the day in sync.
          </div>
        )}

        {view.k === "wall" && tab && (
          <div className="flex h-dvh overflow-hidden">
            <WallRail
              current={tab}
              onSelect={goTab}
              badges={{ lists: groceriesLeft }}
              hidden={children.length === 0 ? ["kids"] : undefined}
              mode={houseMode.mode === "normal" ? null : { label: houseMode.label, line: houseMode.wallLine, tint: houseMode.tint, icon: HOUSE_MODE_ICON[houseMode.mode] }}
              onSleep={() => setManualSleep(true)}
              onParent={() => setGate(true)}
            >
              <RailTimers kids={children} onOpen={openKid} />
            </WallRail>
            <div className="flex min-w-0 flex-1 flex-col">
              <WallTopBar
                now={now}
                tz={tz}
                weather={weather}
                members={members}
                filter={filter}
                onFilter={setFilter}
                showFilter={!solo && (tab === "today" || tab === "calendar" || tab === "chores")}
                greeting={greeting}
                online={kiosk.online}
                syncStatus={kiosk.syncStatus}
              />
              <WaitingAsks
                byId={byId}
                now={now}
                onOpen={(w: WaitingAsk) => {
                  const r = w.ask.resume;
                  if (!r || r.k === "chores") {
                    dropWaiting(w.key);
                    return goTab("chores");
                  }
                  setResume(r);
                  openKid(r.childId);
                }}
              />
              <main key={tab} data-tour="main" data-from={tabFrom ?? undefined} className="tab-in relative min-h-0 flex-1">
                {tab === "today" && solo && (
                  <ParentView
                    kiosk={kiosk}
                    personId={solo.id}
                    onHome={() => {}}
                    embedded
                    footer={
                      <div className="shrink-0">
                        <HouseTiles state={state} today={dayKey} tz={tz} now={now} onOpenLists={() => goTab("lists")} onOpenMeals={() => goTab("meals")} />
                      </div>
                    }
                  />
                )}
                {tab === "today" && !solo && (
                  <TodayView
                    kiosk={kiosk}
                    now={now}
                    members={members}
                    byId={byId}
                    filter={filter}
                    board={board}
                    mode={todayMode}
                    onMode={setTodayMode}
                    onOpenMember={openMember}
                    onOpenCalendar={() => goTab("calendar")}
                    onOpenLists={() => goTab("lists")}
                    onOpenMeals={() => goTab("meals")}
                  />
                )}
                {tab === "calendar" && <CalendarView kiosk={kiosk} members={members} byId={byId} filter={filter} />}
                {tab === "chores" && (
                  <ChoresView
                    kiosk={kiosk}
                    filter={filter}
                    onSelectChild={(id) => {
                      const m = byId.get(id);
                      if (m) openMember(m);
                    }}
                  />
                )}
                {tab === "lists" && <ListsView kiosk={kiosk} />}
                {tab === "meals" && <MealsView kiosk={kiosk} byId={byId} />}
                {tab === "photos" && <PhotosView kiosk={kiosk} />}
                {tab === "kids" && (
                  <KidsView
                    kiosk={kiosk}
                    members={members}
                    onOpenMember={openMember}
                    onOpenLearn={openLearn}
                    onOpenRules={(snap.house_rules ?? []).some((r) => r.kind !== "slip") ? () => setHouseRulesOpen(true) : null}
                  />
                )}
              </main>
            </div>
          </div>
        )}

        {view.k === "parent" && <ParentView kiosk={kiosk} personId={view.id} onHome={goBack} />}
        {view.k === "child" && (
          <ChildView
            key={view.id + (view.anchor ? "-anchor" : "")}
            kiosk={kiosk}
            childId={view.id}
            onHome={goBack}
            onOpenCalm={() => setCalmOpen(true)}
            onAnchorActive={setAnchorActive}
            onLearnActive={setLearnActive}
            autoAnchor={view.anchor}
            startIn={view.learn ? "learn" : "day"}
            learnAsleepUntil={quietNow && eff.learnRestsAtNight !== false ? (quietEnd ?? null) : null}
            intro={introFor === view.id ? "show" : "auto"}
            onIntroDone={() => setIntroFor(null)}
            resume={resume && resume.k !== "chores" && resume.childId === view.id ? resume : null}
          />
        )}

        <KidTimers
          kids={children}
          hide={view.k === "child" ? view.id : null}
          onRing={() => {
            lastActivity.current = Date.now();
            setAsleep(false);
          }}
        />

        {calmOpen && (
          // Calm tools are a child's moment — always the deep-water night look.
          <div data-wall="night">
            <CalmCorner
              tools={snap.calm_tools}
              onCheckIn={(f) => activeChildId && kiosk.checkIn(activeChildId, f)}
              onClose={() => setCalmOpen(false)}
              sound={fxSound}
              haptics={fxHaptics}
              voice={fxSound}
            />
          </div>
        )}

        {houseRulesOpen && <HouseRules rules={snap.house_rules ?? []} onClose={() => setHouseRulesOpen(false)} />}

        {gate && (
          <ParentGate
            verify={kiosk.verifyPin}
            ask={SETTINGS_ASK}
            onSuccess={() => {
              setGate(false);
              setMenu(true);
            }}
            onCancel={() => setGate(false)}
          />
        )}

        {menu && (
          <ParentMenu
            kiosk={kiosk}
            look={look}
            onLook={chooseLook}
            onClose={() => setMenu(false)}
            onQuickAnchor={(id) => {
              setMenu(false);
              setView({ k: "child", id, anchor: true });
            }}
            onTour={() => {
              setMenu(false);
              lastTab.current = "today";
              setView(HOME);
              setTour("replay");
            }}
            onKidIntro={(id) => {
              setMenu(false);
              setIntroFor(id);
              setView({ k: "child", id });
            }}
            onSlip={(id) => {
              setMenu(false);
              setSlipFor(id);
            }}
          />
        )}
        {/* A grown-up logs a slip at the wall (the PIN was just asked for Settings). */}
        {slipChild && <SlipLog kiosk={kiosk} child={slipChild} onClose={() => setSlipFor(null)} />}

        {tour && view.k === "wall" && !rest.shown && !gate && !menu && (
          <WallTour
            key={tour}
            offer={tour === "offer"}
            steps={wallTourSteps({ solo: !!solo, kids: children.length > 0, people: !solo && members.length > 1, offer: tour === "offer" })}
            onTab={goTab}
            onDone={() => {
              wallTourDone();
              setTour(null);
            }}
          />
        )}

        {FEATURES.ai && !asleep && !gate && !menu && state.deviceSecret && (
          <VoiceButton
            deviceSecret={state.deviceSecret}
            onActed={() => void kiosk.syncNow()}
            childId={
              view.k === "child" && activeChild && (activeChild.settings as Record<string, unknown> | null)?.voiceChat === true
                ? activeChild.id
                : null
            }
          />
        )}

        {rest.shown && (
          <RestLayer leaving={rest.leaving}>
            {rest.shown === "sleep" ? (
              <SleepScreen key="sleep" now={now} tz={tz} wakesAt={quietNow ? (quietEnd ?? null) : null} onWake={wake} />
            ) : (
              <RestScreen
                key="rest"
                kiosk={kiosk}
                now={now}
                members={members}
                byId={byId}
                photoIds={framePhotoIds}
                links={photos}
                onWake={wake}
                onOpenKid={(id) => {
                  wake();
                  setView({ k: "child", id });
                }}
              />
            )}
          </RestLayer>
        )}
      </div>
    </div>
  );
}

const SYNC_LABEL: Record<string, string> = {
  idle: "",
  syncing: "Syncing…",
  ok: "Backed up to the cloud",
  error: "Sync hiccup — will retry automatically",
  offline: "Offline — the wall keeps working",
};

function relativeTime(iso: string | null): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return "";
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} d ago`;
}

function ParentMenu({
  kiosk,
  look,
  onLook,
  onClose,
  onQuickAnchor,
  onTour,
  onKidIntro,
  onSlip,
}: {
  /** Log a slip for this kid. */
  onSlip: (childId: string) => void;
  kiosk: Kiosk;
  look: Look;
  onLook: (l: Look) => void;
  onClose: () => void;
  onQuickAnchor: (childId: string) => void;
  /** Play the look around the wall. */
  onTour: () => void;
  /** Open a kid's screen and show them how it works. */
  onKidIntro: (childId: string) => void;
}) {
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmPoints, setConfirmPoints] = useState(false);
  const [pointsErr, setPointsErr] = useState(false);
  const [resettingPoints, setResettingPoints] = useState(false);
  const [anchorPick, setAnchorPick] = useState(false);
  const [tourPick, setTourPick] = useState(false);
  const [slipPick, setSlipPick] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const prefs = useWallPrefs();
  const children = kiosk.state?.snapshot.children ?? [];
  const syncText = SYNC_LABEL[kiosk.syncStatus] ?? "";
  const lastSync = relativeTime(kiosk.lastSync);
  return (
    <>
    <KSheet
      onClose={onClose}
      footer={
        // (Always in reach: the list above it scrolls.)
        <KButton variant="primary" size="lg" className="w-full" onClick={onClose}>
          Done
        </KButton>
      }
      title={
        <>
          <h2 className="font-display text-2xl font-bold text-ktext">Wall settings</h2>
          <p className="mt-1 text-sm text-kmute">
            {syncText || (kiosk.online ? "Online" : "Offline — the wall keeps working")}
            {lastSync ? ` · last synced ${lastSync}` : ""}
          </p>
        </>
      }
    >
      <div className="px-5 pb-3 pt-2">
        <div className="divide-y divide-kline/50 rounded-2xl bg-kraise/50">
          <MenuChoice label="Look">
            <KSegmented<Look>
              size="sm"
              label="This wall's look"
              value={look}
              onChange={onLook}
              items={[
                { key: "auto", label: "Auto" },
                { key: "day", label: "Day" },
                { key: "night", label: "Night" },
              ]}
            />
          </MenuChoice>
          <MenuChoice label="Movement">
            <KSegmented<WallMotion>
              size="sm"
              label="How much this wall moves"
              value={prefs.motion}
              onChange={(motion) => setWallPrefs({ motion })}
              items={[
                { key: "full", label: "Full" },
                { key: "gentle", label: "Gentle" },
                { key: "still", label: "Still" },
              ]}
            />
          </MenuChoice>
          <MenuChoice label="Routine bells" icon={Bell}>
            <KSegmented<"on" | "off">
              size="sm"
              label="Routine bells"
              value={prefs.bells ? "on" : "off"}
              onChange={(v) => setWallPrefs({ bells: v === "on" })}
              items={[
                { key: "on", label: "On" },
                { key: "off", label: "Off" },
              ]}
            />
          </MenuChoice>
          {children.length > 0 && (
            <MenuChoice label="Boats on Today" icon={Sailboat}>
              <KSegmented<"on" | "off">
                size="sm"
                label="Boats on Today"
                value={prefs.boats ? "on" : "off"}
                onChange={(v) => setWallPrefs({ boats: v === "on" })}
                items={[
                  { key: "on", label: "On" },
                  { key: "off", label: "Off" },
                ]}
              />
            </MenuChoice>
          )}
        </div>

        <div className="mt-3 space-y-2.5">
          {/* Being shown around: the wall, or one kid's own screen. */}
          {children.length === 0 ? (
            <MenuRow icon={Compass} label="Show me around" onClick={onTour} />
          ) : !tourPick ? (
            <MenuRow icon={Compass} label="Show me around" onClick={() => setTourPick(true)} />
          ) : (
            <div className="tide-fade rounded-xl bg-kraise p-3">
              <p className="px-1 pb-2 text-[15px] font-semibold text-kmute">Show me around…</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={onTour} className="kiosk-tap min-h-11 rounded-xl bg-kwater/14 px-4 py-2.5 font-semibold text-ktext ring-1 ring-kwater/40">
                  The wall
                </button>
                {children.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => onKidIntro(c.id)}
                    className="kiosk-tap min-h-11 rounded-xl px-4 py-2.5 font-semibold text-ktext ring-1 ring-kline/55"
                    style={{ background: `${childColor(c)}22` }}
                  >
                    {c.name}&apos;s screen
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* A slip, logged here in the kitchen: it lands on that kid's own screen. */}
          {children.length === 0 ? null : !slipPick ? (
            <MenuRow icon={Ticket} label="Log a slip" onClick={() => (children.length === 1 ? onSlip(children[0].id) : setSlipPick(true))} />
          ) : (
            <div className="tide-fade rounded-xl bg-kraise p-3">
              <p className="px-1 pb-2 text-[15px] font-semibold text-kmute">A slip for…</p>
              <div className="flex flex-wrap gap-2">
                {children.map((c) => (
                  <button key={c.id} onClick={() => onSlip(c.id)} className="kiosk-tap min-h-11 rounded-xl px-4 py-2.5 font-semibold text-ktext ring-1 ring-kline/55" style={{ background: `${childColor(c)}22` }}>
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!confirmReset ? (
            <MenuRow icon={RotateCcw} label="Clear today's checkmarks for the kids" onClick={() => setConfirmReset(true)} />
          ) : (
            <KButton
              variant="beacon"
              className="h-16 w-full"
              onClick={() => {
                children.forEach((c) => kiosk.resetDay(c.id));
                setConfirmReset(false);
              }}
            >
              Tap again to clear today&apos;s checkmarks
            </KButton>
          )}
          {!confirmPoints ? (
            <MenuRow
              icon={Star}
              label="Set everyone's stars back to zero"
              danger
              onClick={() => {
                setPointsErr(false);
                setConfirmPoints(true);
              }}
            />
          ) : (
            <KButton
              variant="danger"
              className="h-16 w-full"
              disabled={resettingPoints}
              onClick={async () => {
                if (resettingPoints) return;
                setResettingPoints(true);
                const ok = await kiosk.resetPoints();
                setResettingPoints(false);
                setConfirmPoints(false);
                setPointsErr(!ok);
              }}
            >
              {resettingPoints ? "Resetting…" : "Tap again to set everyone's stars to zero"}
            </KButton>
          )}
          {pointsErr && <p className="px-1 text-sm text-kdanger">That didn&apos;t go through. Connect to Wi-Fi and try again.</p>}
          {/* Quick Anchor — start a calm session for a child in the moment (§11.2) */}
          {children.length > 0 &&
            (!anchorPick ? (
              <MenuRow icon={Heart} label="Start a calm-down for a child" onClick={() => setAnchorPick(true)} />
            ) : (
              <div className="rounded-xl bg-kraise p-3">
                <p className="px-1 pb-2 text-sm font-semibold text-kmute">Start a calm-down for…</p>
                <div className="flex flex-wrap gap-2">
                  {children.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onQuickAnchor(c.id)}
                      className="kiosk-tap rounded-xl px-4 py-2.5 font-semibold text-ktext ring-1 ring-kline/55"
                      style={{ background: `${childColor(c)}22` }}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          <MenuRow
            icon={RefreshCw}
            label={kiosk.syncStatus === "syncing" ? "Checking for changes…" : "Check for changes now"}
            onClick={() => void kiosk.syncNow(true)}
          />
          <MenuRow icon={Wrench} label="Troubleshooting" onClick={() => setDebugOpen(true)} />
          {!confirmUnpair ? (
            <MenuRow icon={LogOut} label="Disconnect this wall" danger onClick={() => setConfirmUnpair(true)} />
          ) : (
            <KButton variant="danger" className="h-16 w-full" onClick={() => void kiosk.unpair()}>
              Tap again to disconnect this wall
            </KButton>
          )}
        </div>

        <VersionLine />
      </div>
    </KSheet>
      {debugOpen && (
        <div>
          <VoiceDebug
            onBack={() => setDebugOpen(false)}
            sync={{
              online: kiosk.online,
              plusActive: kiosk.state?.snapshot.household.plus_active ?? false,
              syncStatus: kiosk.syncStatus,
              lastSync: kiosk.lastSync,
              realtimeStatus: kiosk.realtimeStatus,
              lastNudgeAt: kiosk.lastNudgeAt,
              lastPropagationMs: kiosk.lastPropagationMs,
              outboxDepth: kiosk.outboxDepth,
              deadLetterDepth: kiosk.deadLetterDepth,
              clockSuspect: kiosk.clockSuspect,
            }}
          />
        </div>
      )}
    </>
  );
}

/** One choice about this wall: what it is on the left, the options on the right. */
function MenuChoice({ label, icon: Icon, children }: { label: string; icon?: typeof RefreshCw; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 pl-4 pr-2">
      <span className="flex items-center gap-2 text-[15px] font-semibold text-ktext">
        {Icon && <Icon className="h-4 w-4 text-kmute" />}
        {label}
      </span>
      {children}
    </div>
  );
}

function MenuRow({
  icon: Icon,
  label,
  onClick,
  danger = false,
}: {
  icon: typeof RefreshCw;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "kiosk-tap flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left font-semibold",
        danger ? "bg-red-500/10 text-kdanger" : "bg-kraise text-ktext",
      )}
    >
      <Icon className="h-5 w-5" />
      {label}
    </button>
  );
}
