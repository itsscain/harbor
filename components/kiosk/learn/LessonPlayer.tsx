"use client";

import { Glyph, GlyphRow, WithGlyphs } from "./art/Glyph";
import { Pet, type PetReact } from "./boat/Pet";
import { SideBoat } from "./KidBoat";
import { LessonBackdrop, SeaLane } from "./LessonScene";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Anchor, Ear, Flame, Lightbulb, Play, ScrollText, Star, Target, Volume2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Activity, Lesson } from "@/lib/learn/types";
import type { BoatLook } from "@/lib/learn/meta";
import type { Skills } from "@/lib/learn/mastery";
import type { Creature } from "@/lib/learn/reef";
import type { StudioSong } from "@/lib/learn/mus/song";
import { COURSES, SUBJECT_LOOK, levelLabel, spiralItems } from "@/lib/learn/curriculum";
import { rng, int } from "@/lib/learn/gen";
import { COMBO, PRAISE, RETRY, SAY, lessonClipKeys, type VoiceLevel } from "@/lib/learn/script";
import { partsKey, preload, say, speakingNow, stopVoice, subscribeVoice, type Part } from "@/lib/learn/audio";
import { sfx, buzz } from "@/lib/learn/sfx";
import { BurstLayer, Chunk, ShellIcon, useBursts } from "./kit";
import { FitStage } from "./FitStage";
import { VoiceCtx, type LessonFx } from "./acts/common";
import { MeetAct, FindLetterAct, FirstSoundAct, RhymeAct, ReadWordAct, BuildAct, BlendAct, PopAct, SentenceAct } from "./acts/ReadingActs";
import { TraceAct } from "./acts/TraceAct";
import { CountAct, MakeAct, AddAct } from "./acts/MathActs";
import { ChoiceAct, KeypadAct, ScenarioAct } from "./acts/ChoiceActs";
import { SortAct, OrderAct, MatchAct, PlaceAct } from "./acts/DragActs";
import { StoryAct } from "./acts/StoryAct";
import { VerseAct } from "./acts/VerseAct";
import { SpotAct, SlotsAct, ReflectAct } from "./acts/CharacterActs";
import { CodeAct } from "./code/CodeAct";
import { ConceptAct } from "./lab/ConceptAct";
import { PredictAct } from "./lab/PredictAct";
import { LoopFindAct } from "./lab/LoopFindAct";
import { RecipeAct } from "./lab/RecipeAct";
import { FactoryAct } from "./lab/FactoryAct";
import { VariableAct } from "./lab/VariableAct";
import { EventsAct } from "./lab/EventsAct";
import { BinaryAct, SearchAct, SwapSortAct, CipherAct, LogicAct, MachineAct, PlotAct } from "./lab/PuzzleActs";
import { LabAct } from "./science/LabAct";
import { CodeReadAct } from "./lab/CodeReadAct";
import { CreatureView } from "./tank/CreatureView";
import { IdeaAct } from "./music/acts/IdeaAct";
import { ListenAct } from "./music/acts/ListenAct";
import { RhythmAct } from "./music/acts/RhythmAct";
import { MelodyAct } from "./music/acts/MelodyAct";
import { StaffAct } from "./music/acts/StaffAct";
import { KeysAct } from "./music/acts/KeysAct";
import { MeasureAct } from "./music/acts/MeasureAct";
import { BeatLabAct } from "./music/acts/BeatLabAct";
import { ComposeAct } from "./music/acts/ComposeAct";
import { ConductAct } from "./music/acts/ConductAct";
import { SoundSortAct } from "./music/acts/SoundSortAct";
import { WaveAct } from "./music/acts/WaveAct";
import { FormAct } from "./music/acts/FormAct";
import { LyricsAct } from "./music/acts/LyricsAct";
import { ChordsAct } from "./music/acts/ChordsAct";
import { useMusicPlaying } from "./music/kit/player";
import { InstrumentPic } from "./music/kit/kit";
import { powerName } from "@/lib/learn/mus/powers";

/** The picture for a Studio unlock (a drum or instrument shows itself). */
const unlockPicOf = (key: string) => {
  const [kind, id] = key.split(":");
  return kind === "drum" || kind === "inst" ? id : kind === "groove" ? "drumkit" : kind === "tool" && id === "chords" ? "piano" : "notes";
};

// One level, start to finish. Proven learning moves, built in:
//  • first-try accuracy decides the stars (60% passes) — honest, so the map means something;
//  • every miss gets a second chance, hints that climb, and the "why" once it's found;
//  • missed items come back in a retry round before the level ends (retrieval practice);
//  • a couple of "from before" items weave in skills that are due (spaced repetition);
//  • per-skill results go home, so the next practice targets exactly what's shaky.
// And the fun: a boat that sails the progress lane, combos that climb, boss levels with a sea
// monster to beat, and the occasional golden fish worth bonus shells.
//
// And no winning by tapping everything: a child who can't read hears the question before the
// answers wake up; a wrong answer pauses taps for a moment; two quick misses in a row ("tapping
// without looking") bring a coach that stops everything and asks the question again.

export type LessonOutcome = {
  correct: number;
  total: number;
  skills: Record<string, [number, number]>;
  durationSec: number;
  bestCombo: number;
  fishShells: number;
  /** Skills missed on the first try (for a Practice Cove detour). */
  missed: string[];
};

type Item = { act: Activity; kind: "main" | "spiral" | "retry"; scored: boolean };

const FLOW_CLIPS = [...PRAISE, ...RETRY, ...COMBO, SAY.wantToLeave, SAY.keepGoing, SAY.fromBefore, SAY.retryRound, SAY.goldenFish, SAY.lookFirst, SAY.bossTime, SAY.reviewTime, SAY.hint, SAY.listenAgain, SAY.lessonDone, SAY.perfect, SAY.almost];
/** Seconds since a moment (helpers, so the clock stays out of render). */
const secondsSince = (t: number) => Math.round((Date.now() - t) / 1000);
const nowMs = () => Date.now();
/** Introductions (meet a letter, hear a story or a verse) and reflections have nothing to get
 *  wrong — they teach, and the items after them check. */
const isScored = (a: Activity) => a.kind !== "meet" && a.kind !== "story" && a.kind !== "reflect" && a.kind !== "concept" && a.kind !== "idea" && !(a.kind === "verse" && a.v.step === "listen");
/** Big hands-on activities (a whole program, a factory, an experiment) aren't replayed in the
 *  retry round — the level's next items and later reviews bring the skill back instead. */
const LONG_KINDS = new Set<Activity["kind"]>(["code", "predict", "loopfind", "recipe", "factory", "variable", "events", "search", "swapsort", "lab", "concept", "idea", "beatlab", "compose", "conduct", "soundsort", "form", "chords", "measure", "lyrics", "wave"]);

function ActView({ act: a, ...props }: { act: Activity; fx: LessonFx; onDone: (m: number) => void }): ReactNode {
  switch (a.kind) {
    case "meet": return <MeetAct act={a} {...props} />;
    case "trace": return <TraceAct act={a} {...props} />;
    case "find-letter": return <FindLetterAct act={a} {...props} />;
    case "first-sound": return <FirstSoundAct act={a} {...props} />;
    case "rhyme": return <RhymeAct act={a} {...props} />;
    case "build": return <BuildAct act={a} {...props} />;
    case "blend": return <BlendAct act={a} {...props} />;
    case "read-word": return <ReadWordAct act={a} {...props} />;
    case "pop": return <PopAct act={a} {...props} />;
    case "sentence": return <SentenceAct act={a} {...props} />;
    case "count": return <CountAct act={a} {...props} />;
    case "make": return <MakeAct act={a} {...props} />;
    case "add": return <AddAct act={a} {...props} />;
    case "choice": return <ChoiceAct act={a} {...props} />;
    case "keypad": return <KeypadAct act={a} {...props} />;
    case "scenario": return <ScenarioAct act={a} {...props} />;
    case "sort": return <SortAct act={a} {...props} />;
    case "order": return <OrderAct act={a} {...props} />;
    case "match": return <MatchAct act={a} {...props} />;
    case "place": return <PlaceAct act={a} {...props} />;
    case "code": return <CodeAct act={a} {...props} />;
    case "story": return <StoryAct act={a} {...props} />;
    case "verse": return <VerseAct act={a} {...props} />;
    case "spot": return <SpotAct act={a} {...props} />;
    case "slots": return <SlotsAct act={a} {...props} />;
    case "reflect": return <ReflectAct act={a} {...props} />;
    case "concept": return <ConceptAct act={a} {...props} />;
    case "predict": return <PredictAct act={a} {...props} />;
    case "loopfind": return <LoopFindAct act={a} {...props} />;
    case "recipe": return <RecipeAct act={a} {...props} />;
    case "factory": return <FactoryAct act={a} {...props} />;
    case "variable": return <VariableAct act={a} {...props} />;
    case "events": return <EventsAct act={a} {...props} />;
    case "binary": return <BinaryAct act={a} {...props} />;
    case "search": return <SearchAct act={a} {...props} />;
    case "swapsort": return <SwapSortAct act={a} {...props} />;
    case "cipher": return <CipherAct act={a} {...props} />;
    case "logic": return <LogicAct act={a} {...props} />;
    case "machine": return <MachineAct act={a} {...props} />;
    case "plot": return <PlotAct act={a} {...props} />;
    case "lab": return <LabAct act={a} {...props} />;
    case "coderead": return <CodeReadAct act={a} {...props} />;
    case "idea": return <IdeaAct act={a} {...props} />;
    case "listen": return <ListenAct act={a} {...props} />;
    case "rhythm": return <RhythmAct act={a} {...props} />;
    case "melody": return <MelodyAct act={a} {...props} />;
    case "staff": return <StaffAct act={a} {...props} />;
    case "keys": return <KeysAct act={a} {...props} />;
    case "measure": return <MeasureAct act={a} {...props} />;
    case "beatlab": return <BeatLabAct act={a} {...props} />;
    case "compose": return <ComposeAct act={a} {...props} />;
    case "conduct": return <ConductAct act={a} {...props} />;
    case "soundsort": return <SoundSortAct act={a} {...props} />;
    case "wave": return <WaveAct act={a} {...props} />;
    case "form": return <FormAct act={a} {...props} />;
    case "lyrics": return <LyricsAct act={a} {...props} />;
    case "chords": return <ChordsAct act={a} {...props} />;
  }
}

export function LessonPlayer({
  lesson,
  playId,
  skills,
  voice,
  look,
  reduced,
  dusk,
  buddy,
  tutorials,
  onTutorial,
  onSaveSong,
  onExit,
  onComplete,
}: {
  lesson: Lesson;
  /** Unique per play (seeds shuffles, the surprise fish, the result's id). */
  playId: string;
  /** The child's skill memory (picks the "from before" items). */
  skills: Skills;
  voice: VoiceLevel;
  look: BoatLook;
  reduced: boolean;
  /** Evening: the sea under a dusky sky. */
  dusk?: boolean;
  /** The reef buddy who cheers from the corner. */
  buddy?: { creature: Creature; scale: number } | null;
  /** Tutorials this child has finished ("boat,…"), and how to record one. */
  tutorials: string;
  onTutorial: (id: string) => void;
  /** Music: a creation to keep in the Studio. */
  onSaveSong?: (song: StudioSong) => void;
  onExit: () => void;
  onComplete: (o: LessonOutcome) => void;
}) {
  // The queue: the lesson, with up to two due skills from earlier woven in.
  const [queue, setQueue] = useState<Item[]>(() => {
    const main: Item[] = lesson.activities.map((act) => ({ act, kind: "main", scored: isScored(act) }));
    const extra = lesson.kind === "lesson" ? spiralItems(lesson, skills, nowMs(), main.length >= 6 ? 2 : 1) : [];
    const out = [...main];
    extra.forEach((act, k) => out.splice(Math.min(out.length, Math.round(((k + 1) * out.length) / (extra.length + 1)) + k), 0, { act, kind: "spiral", scored: false }));
    return out;
  });
  const [i, setI] = useState(0);
  const [results, setResults] = useState<number[]>([]); // mistakes per queue item
  const [retryAnnounced, setRetryAnnounced] = useState(false);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [comboFlash, setComboFlash] = useState<{ n: number; k: number } | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [ready, setReady] = useState(false);
  // The level card stays up for a moment (a beat of anticipation), even when everything is cached.
  const [introDone, setIntroDone] = useState(false);
  const [why, setWhy] = useState<{ text: string; k: number } | null>(null);
  const [bossHit, setBossHit] = useState(0);
  const [fish, setFish] = useState<{ k: number; caught: boolean; x?: number; y?: number; n?: number } | null>(null);
  const [fishShells, setFishShells] = useState(0);
  const [cheer, setCheer] = useState(0);
  // The pet (on the boat up top, and big in the corner) cheers a right answer and tilts its head
  // kindly at a miss, with a speech bubble that says what the voice says.
  const [petReact, setPetReact] = useState<PetReact>(null);
  const [bubble, setBubble] = useState<{ text: string; k: number; good: boolean } | null>(null);
  useEffect(() => {
    if (!bubble) return;
    const t = window.setTimeout(() => setBubble(null), 1900);
    return () => window.clearTimeout(t);
  }, [bubble]);
  const [glow, setGlow] = useState<{ k: number; gold: boolean } | null>(null);
  // The guessing guard: which activity has been heard, a short pause after a miss, the coach.
  const [heardAt, setHeardAt] = useState(-1);
  const [cooling, setCooling] = useState(false);
  const [coach, setCoach] = useState<number | null>(null);
  const missTimes = useRef<number[]>([]);
  const coolTimer = useRef<number | undefined>(undefined);
  // The latest "record a tutorial" callback (a stable fx doesn't change every time the app renders).
  const tutorialRef = useRef(onTutorial);
  const saveRef = useRef(onSaveSong);
  useEffect(() => {
    tutorialRef.current = onTutorial;
    saveRef.current = onSaveSong;
  });
  const promptRef = useRef<Part[]>([]);
  const comboRef = useRef(0);
  const praiseRef = useRef(0);
  const startedAt = useRef(0);
  const { bursts, fireAt } = useBursts();
  const boss = lesson.kind === "boss";
  const scoredMain = queue.filter((q) => q.kind === "main" && q.scored).length;
  const bossHp = boss ? scoredMain - queue.slice(0, results.length).filter((q, k) => q.kind === "main" && q.scored && results[k] === 0).length : 0;

  // The surprise: about one level in three, a golden fish swims by partway through.
  const fishAt = useMemo(() => {
    const r = rng(`fish:${playId}`);
    return r() < 0.34 && lesson.activities.length >= 4 ? int(r, 2, lesson.activities.length - 2) : -1;
  }, [playId, lesson.activities.length]);

  // A level with a story waits on its card until the story's been told (then "Let's go!").
  const [storyTold, setStoryTold] = useState(false);
  useEffect(() => {
    if (lesson.intro) return;
    const t = window.setTimeout(() => setIntroDone(true), reduced ? 300 : 1400);
    return () => window.clearTimeout(t);
  }, [reduced, lesson.intro]);
  useEffect(() => {
    if (!lesson.intro || !ready) return;
    const told = () => setStoryTold(true);
    if (voice === "keys") {
      const t = window.setTimeout(told, 1200);
      return () => window.clearTimeout(t);
    }
    const cap = window.setTimeout(told, 14000);
    void say(lesson.intro).then(told);
    return () => window.clearTimeout(cap);
  }, [lesson.intro, ready, voice]);

  // Warm every sound this level needs before the first activity speaks.
  useEffect(() => {
    let live = true;
    startedAt.current = Date.now();
    const keys = [...lessonClipKeys(lesson), ...FLOW_CLIPS];
    const timeout = window.setTimeout(() => live && setReady(true), 2500); // never hold a kid back
    void preload(keys).then(() => {
      if (!live) return;
      window.clearTimeout(timeout);
      setReady(true);
      if (lesson.kind === "boss") {
        sfx("boss");
        void say(SAY.bossTime);
      } else if (lesson.kind === "review") void say(SAY.reviewTime);
    });
    return () => {
      live = false;
      window.clearTimeout(timeout);
      stopVoice();
    };
  }, [lesson]);

  const cur = queue[i];
  const firstTime = useMemo(() => !queue.slice(0, i).some((q) => q.act.kind === cur?.act.kind), [queue, i, cur]);

  const right = useCallback(
    (el?: Element | null, extra: Part[] = []) => {
      const n = comboRef.current + 1;
      comboRef.current = n;
      setCombo(n);
      setBestCombo((b) => Math.max(b, n));
      sfx("correct", n - 1);
      buzz([0, 18, 30, 18]);
      fireAt(el ?? null, "star", n >= 3 ? 14 : 10);
      setCheer((c) => c + 1);
      setGlow({ k: Date.now(), gold: n >= 5 });
      let line: string;
      if (n === 3 || n === 5 || n === 8 || n === 12) {
        line = COMBO[(n === 3 ? 2 : n === 5 ? 0 : n === 8 ? 1 : 3) % COMBO.length];
        setComboFlash({ n, k: Date.now() });
      } else line = PRAISE[praiseRef.current++ % PRAISE.length];
      setPetReact({ mood: "cheer", k: Date.now() });
      setBubble({ text: line, k: Date.now(), good: true });
      void say([line, ...(extra.length ? [{ gap: 120 }, ...extra] : [])]);
    },
    [fireAt],
  );
  // A miss pauses taps for a moment (no machine-gunning every answer). Two misses within a few
  // seconds = tapping without looking: the coach stops everything and asks the question again.
  // Returns true when the coach takes over (it does the talking).
  const guard = useCallback((): boolean => {
    const now = Date.now();
    const recent = [...missTimes.current.filter((t) => now - t < 4000), now];
    missTimes.current = recent;
    window.clearTimeout(coolTimer.current);
    if (recent.length >= 2) {
      missTimes.current = [];
      setCoach(now);
      const off = () => setCoach((c) => (c === now ? null : c));
      window.setTimeout(() => void say([SAY.lookFirst, { gap: 250 }, ...promptRef.current]).then(() => window.setTimeout(off, 350)), 600);
      window.setTimeout(off, 9000); // never stuck
      return true;
    }
    setCooling(true);
    coolTimer.current = window.setTimeout(() => setCooling(false), 900);
    return false;
  }, []);
  const miss = useCallback(() => {
    comboRef.current = 0;
    setCombo(0);
    setPetReact({ mood: "oops", k: Date.now() });
    setBubble({ text: "Try again", k: Date.now(), good: false });
    sfx("wrong");
    buzz([0, 30, 40, 30]);
    guard();
  }, [guard]);
  const wrong = useCallback(
    (el?: Element | null, reprompt: Part[] = []) => {
      comboRef.current = 0;
      setCombo(0);
      sfx("wrong");
      buzz([0, 30, 40, 30]);
      setPetReact({ mood: "oops", k: Date.now() });
      if (guard()) return;
      const line = RETRY[praiseRef.current++ % RETRY.length];
      setBubble({ text: line, k: Date.now(), good: false });
      void say([line, ...(reprompt.length ? [{ gap: 250 }, ...reprompt] : [])]);
      void el;
    },
    [guard],
  );
  const explain = useCallback(async (text: string, parts?: Part[]) => {
    setWhy({ text, k: Date.now() });
    const t0 = Date.now();
    if (parts?.length) await say(parts);
    const left = Math.max(0, 2300 - (Date.now() - t0));
    await new Promise((r) => window.setTimeout(r, left));
    setWhy(null);
  }, []);

  const fx: LessonFx = useMemo(
    () => ({
      say,
      setPrompt: (p) => {
        promptRef.current = p;
      },
      right,
      wrong,
      miss,
      explain,
      burst: (el, kind, count) => fireAt(el ?? null, kind, count),
      firstTime,
      seed: `${playId}:${i}`,
      reduced,
      voice,
      look,
      tutorialDone: (id) => tutorials.split(",").includes(id),
      completeTutorial: (id) => tutorialRef.current(id),
      saveSong: (song) => saveRef.current?.(song),
    }),
    [right, wrong, miss, explain, fireAt, firstTime, playId, i, reduced, voice, look, tutorials],
  );

  const finish = (all: number[], q: Item[]) => {
    const sk: Record<string, [number, number]> = {};
    let correct = 0;
    let total = 0;
    const missed = new Set<string>();
    q.forEach((it, k) => {
      if (it.kind === "retry" || !isScored(it.act)) return;
      const ok = all[k] === 0;
      if (it.act.skill) {
        const cur = sk[it.act.skill] ?? [0, 0];
        sk[it.act.skill] = [cur[0] + (ok ? 1 : 0), cur[1] + 1];
        if (!ok) missed.add(it.act.skill);
      }
      if (it.kind === "main") {
        total++;
        if (ok) correct++;
      }
    });
    onComplete({ correct, total, skills: sk, durationSec: secondsSince(startedAt.current), bestCombo, fishShells, missed: [...missed] });
  };

  const onDone = (m: number) => {
    const all = [...results, m];
    setResults(all);
    if (boss && cur?.kind === "main" && cur.scored && m === 0) setBossHit((h) => h + 1);
    // The fish swims by a little after the next question has been asked — and only speaks up if
    // nothing else is being said (it must never talk over a question).
    if (i === fishAt)
      window.setTimeout(() => {
        setFish({ k: Date.now(), caught: false });
        sfx("fish");
        if (!speakingNow()) void say(SAY.goldenFish);
      }, 2600);
    let q = queue;
    if (all.length >= q.length) {
      // Retry round: the ones missed on the first try come back once (not code — those were solved).
      const again = !retryAnnounced ? q.filter((it, k) => it.kind !== "retry" && all[k] > 0 && !LONG_KINDS.has(it.act.kind) && isScored(it.act)).slice(0, 3) : [];
      if (again.length) {
        q = [...q, ...again.map((it) => ({ act: it.act, kind: "retry" as const, scored: false }))];
        setQueue(q);
        setRetryAnnounced(true);
        window.setTimeout(() => void say(SAY.retryRound), 600);
      } else return finish(all, q);
    }
    setI(all.length);
  };

  useEffect(() => {
    if (!comboFlash) return;
    const t = window.setTimeout(() => setComboFlash(null), 1600);
    return () => window.clearTimeout(t);
  }, [comboFlash]);
  useEffect(() => {
    if (!fish || fish.caught) return;
    const t = window.setTimeout(() => setFish(null), 8200);
    return () => window.clearTimeout(t);
  }, [fish]);

  // Caught the moment a finger touches it (a tap that waits for the finger to lift misses a fish
  // that's already swum on). The prize pops right where it was caught, and the button stays put
  // under the finger, so lifting it can't land on an answer underneath.
  const catchFish = (el: HTMLElement) => {
    if (!fish || fish.caught) return;
    const r = el.getBoundingClientRect();
    const n = 8 + Math.floor(rng(`fishv:${playId}`)() * 13);
    setFish({ ...fish, caught: true, x: r.left + r.width / 2, y: r.top + r.height / 2, n });
    setFishShells((s) => s + n);
    sfx("coin");
    buzz([0, 20, 30, 20]);
    fireAt(el, "sea", 16);
    window.setTimeout(() => setFish(null), 1600);
  };

  // Listen first: a child who can't read hears each question before its answers wake up (until
  // the question has been said, or a few seconds pass).
  const listening = voice === "all" && ready && introDone && !!cur && heardAt !== i;
  useEffect(() => {
    if (!listening) return;
    let started = false;
    const heard = () => setHeardAt(i);
    const unsub = subscribeVoice(() => {
      const now = speakingNow();
      const asked = promptRef.current.length > 0 && now === partsKey(promptRef.current);
      if (asked) started = true;
      else if (started) window.setTimeout(heard, 200);
    });
    const quiet = window.setTimeout(() => !started && heard(), 1800);
    const cap = window.setTimeout(heard, 6500);
    return () => {
      unsub();
      window.clearTimeout(quiet);
      window.clearTimeout(cap);
    };
  }, [listening, i]);

  const kindBadge = cur?.kind === "spiral" ? "🗺️ From before" : cur?.kind === "retry" ? "🔁 Try again" : null;
  const music = useMusicPlaying();
  /** The activity on the stage reaches the companion's corner. */
  const [crowded, setCrowded] = useState(false);

  return (
    <div className="fixed inset-0 z-[45] flex flex-col overflow-hidden">
      <LessonBackdrop subject={lesson.subject} dusk={dusk} reduced={reduced} />
      {/* The companion in the corner — the child's own boat pet (or their aquarium buddy) — cheering every
          right answer and saying so in a bubble. It sits behind the activity, so a tall one's buttons
          are never covered; when an activity's cards reach its corner it steps out of the way
          (it would only peek out from behind them). */}
      {ready && introDone && (look.pet || buddy) && (
        <div className={cn("pointer-events-none fixed bottom-2 left-2 flex items-end transition-opacity duration-500", crowded && "opacity-0")} aria-hidden>
          <span className={cn("relative block drop-shadow-[0_8px_10px_rgba(0,0,0,0.4)]", music.playing && !reduced && "m-groove")} style={music.playing ? ({ "--beat": `${60 / Math.max(40, music.bpm)}s` } as CSSProperties) : undefined}>
            {look.pet ? (
              <Pet id={look.pet} size={132} react={petReact} still={reduced} mood={dusk ? "sleep" : "idle"} />
            ) : (
              buddy && (
                <span key={cheer} className={cn("block", cheer > 0 && "l-hop")}>
                  <CreatureView id={buddy.creature.id} size={Math.round(104 * buddy.scale)} react={cheer} animate={!reduced} />
                </span>
              )
            )}
          </span>
          {bubble && (
            <span key={bubble.k} className={cn("l-say l-paper -ml-3 mb-[86px] max-w-[230px] rounded-[22px] rounded-bl-[6px] px-4 py-2 font-display text-[19px] font-bold leading-tight", bubble.good ? "text-[#1d8a5a]" : "text-[var(--l-paper-ink-2)]")}>
              {bubble.text}
            </span>
          )}
        </div>
      )}

      <BurstLayer bursts={bursts} />
      {/* A right answer warms the edges of the screen (gold when the streak is hot). */}
      {glow && !reduced && <div key={glow.k} className={cn("l-edge-glow pointer-events-none fixed inset-0 z-[60]", glow.gold && "l-edge-glow-gold")} aria-hidden />}
      {/* Top bar: leave · the boat sailing the lane · combo · hear again */}
      <div className="relative flex items-center gap-4 px-5 pb-1 pt-3 sm:px-8">
        <button type="button" aria-label="Stop the level" onClick={() => (sfx("tap"), setConfirmExit(true), void say(SAY.wantToLeave))} className="l-pill shrink-0" data-round>
          <X className="h-6 w-6" strokeWidth={2.6} />
        </button>
        <SeaLane done={results.length} total={queue.length} boss={boss} look={look} reduced={reduced} hot={combo >= 5} petReact={petReact} />
        <div className="l-pill l-combo shrink-0" data-on={combo >= 2 || undefined} role="img" aria-label={`${combo} in a row`}>
          <Flame className={cn("h-6 w-6", combo >= 2 && "fill-current")} strokeWidth={2.2} aria-hidden />
          {combo >= 2 && <span key={combo} className="l-pop-in tabular-nums" aria-hidden>{combo}</span>}
        </div>
        <Chunk tone="blue" aria-label="Hear it again" onClick={() => (sfx("tap"), promptRef.current.length && void say(promptRef.current))} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full">
          <Volume2 className="h-7 w-7" strokeWidth={2.4} />
        </Chunk>
      </div>

      {/* The boss: a piece of its strength per question (a right answer takes one). */}
      {boss && ready && (
        <div className="l-boss" role="img" aria-label={`The Kraken: ${Math.max(0, bossHp)} of ${scoredMain} left`}>
          <span key={bossHit} className={cn("block", bossHit > 0 && "l-hit")}>
            <Glyph e="🐙" size={44} />
          </span>
          <span className="l-boss__name">{bossHp <= 0 ? "Beaten" : "Kraken"}</span>
          <span className="l-boss__hp">
            {Array.from({ length: scoredMain }, (_, k) => (
              <i key={k} data-on={k < bossHp || undefined} />
            ))}
          </span>
        </div>
      )}

      {/* The activity */}
      <div className="relative flex min-h-0 flex-1">
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 pb-4 pt-1 sm:px-8">
          {ready && introDone && cur ? (
            <div key={i} className="l-slide-in flex h-full w-full max-w-[1180px] flex-col items-center justify-center gap-1">
              {/* One reserved row for the little signs ("From before", "Listen…"), so they never cover the
                  question and nothing jumps when the reading ends. */}
              <div className="flex h-9 shrink-0 items-center justify-center gap-3">
                {kindBadge && (
                  <span className="l-sign l-pop-in">
                    <WithGlyphs text={kindBadge} />
                  </span>
                )}
                {listening && coach === null && (
                  <span className="l-sign l-sign--listen l-pop-in">
                    <Ear className="l-hear-wiggle h-5 w-5" strokeWidth={2.4} aria-hidden /> Listen
                  </span>
                )}
              </div>
              <FitStage on={FIT_KINDS.has(cur.act.kind)} still={reduced} fill={FILL_KINDS.has(cur.act.kind)} dim={listening || coach !== null} onCrowd={setCrowded}>
                <VoiceCtx.Provider value={voice}>
                  <ActView act={cur.act} fx={fx} onDone={onDone} />
                </VoiceCtx.Provider>
              </FitStage>
            </div>
          ) : (
            <LevelCard lesson={lesson} items={scoredMain} boss={boss} look={look} onGo={lesson.intro && storyTold ? () => setIntroDone(true) : undefined} />
          )}
          {comboFlash && (
            <div key={comboFlash.k} className="l-flash l-pop-in pointer-events-none absolute left-1/2 top-6 -translate-x-1/2">
              <Flame className="h-7 w-7 fill-current" strokeWidth={2} aria-hidden />
              {comboFlash.n} in a row
            </div>
          )}
          {why && (
            <div key={why.k} className="l-why l-paper l-pop-in pointer-events-none absolute bottom-6 left-1/2 z-[5] w-[min(92%,760px)] -translate-x-1/2">
              <Lightbulb className="h-7 w-7 shrink-0 text-[#b7791f]" strokeWidth={2.2} aria-hidden />
              <span>
                <WithGlyphs text={why.text} />
              </span>
            </div>
          )}
        </div>
        {/* The guard: while the question is being asked, for a moment after a miss, and while the
            coach talks, taps on the activity are held (the top bar still works). */}
        {ready && introDone && cur && (listening || cooling || coach !== null) && (
          <div className="absolute inset-0 z-[20]" aria-hidden>
            {coach !== null && (
              <div key={coach} className="l-panel l-coach-in absolute left-1/2 top-[22%] flex w-[min(90%,540px)] flex-col items-center gap-2 px-8 py-7 text-center" style={{ boxShadow: "inset 0 0 0 1px var(--l-line-2), 0 34px 80px -24px rgba(0,0,0,0.95)" }}>
                <Glyph e="👀" size={80} />
                <p className="font-display text-[30px] font-extrabold leading-tight text-[var(--l-ink)]">Stop and look first</p>
                <p className="text-[19px] font-medium text-[var(--l-ink-2)]">Listen to the question again, then choose.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* The golden fish (a big invisible net around it, so a small finger can catch it) */}
      {fish && (
        <button
          key={fish.k}
          type="button"
          onPointerDown={(e) => catchFish(e.currentTarget)}
          className={cn("fixed z-[60] flex touch-none select-none items-center justify-center p-7 leading-none", !fish.caught && "l-swim left-0 top-[30%]")}
          style={fish.caught ? { left: fish.x, top: fish.y, transform: "translate(-50%, -50%)" } : undefined}
          aria-label="Catch the golden fish"
        >
          {fish.caught ? (
            <span className="l-paper l-pop-in flex items-center gap-2 whitespace-nowrap rounded-full px-5 py-2 font-display text-[34px] font-extrabold text-[var(--l-gold-ink)]">
              +{fish.n} <ShellIcon size={40} />
            </span>
          ) : (
            <Glyph e="🐠" size={110} className="drop-shadow-[0_0_22px_rgba(246,196,83,0.6)]" />
          )}
        </button>
      )}

      {confirmExit && (
        <div className="l-dialog">
          <div className="l-panel l-dialog__card l-pop-in">
            <span className="l-dialog__mark" aria-hidden>
              <Anchor className="h-9 w-9" strokeWidth={2} />
            </span>
            <p className="l-dialog__title">Stop this level?</p>
            <p className="l-dialog__sub">You can finish it later. Nothing you&rsquo;ve done is lost.</p>
            <div className="mt-6 flex flex-col gap-3">
              <Chunk tone="green" onClick={() => (sfx("pick"), setConfirmExit(false), void say(SAY.keepGoing))} className="h-16 rounded-full font-display text-[22px] font-extrabold">
                Keep going
              </Chunk>
              <Chunk tone="glass" onClick={() => (sfx("tap"), onExit())} className="h-14 rounded-full font-display text-[19px] font-bold">
                Stop for now
              </Chunk>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** The activities that are laid out small and only ever tapped or dragged with the shared drag
 *  (kit.tsx useDrag): the stage shows them as large as the wall allows. The ones that do their
 *  own pointer math (tracing, the code editor, the music keys) lay themselves out for the screen. */
const FIT_KINDS = new Set<Activity["kind"]>(["meet", "find-letter", "first-sound", "rhyme", "read-word", "build", "pop", "sentence", "count", "make", "add", "choice", "keypad", "scenario", "sort", "order", "match", "place", "spot", "slots", "reflect", "verse", "listen", "loopfind", "predict", "variable", "binary", "search", "swapsort", "cipher", "logic", "machine", "plot", "coderead", "factory"]);
/** The ones that are a workspace: they take the whole stage, whatever its height. */
const FILL_KINDS = new Set<Activity["kind"]>(["code", "concept", "idea"]);
/** The card a level opens with: which level, what it's called, how many challenges, and three
 *  stars waiting to be won (boss and review levels get their own banners). */
function LevelCard({ lesson, items, boss, onGo, look }: { lesson: Lesson; items: number; boss: boolean; onGo?: () => void; look: BoatLook }) {
  const sl = SUBJECT_LOOK[lesson.subject];
  const isPractice = lesson.id.startsWith("practice:");
  return (
    <div className="l-panel lv-card l-card-in" style={{ "--tone": sl.to } as CSSProperties}>
      {/* Your boat, setting out for this level. */}
      <span className="l-boat-in lv-card__boat" aria-hidden>
        <SideBoat look={look} size={96} />
      </span>
      <span className="l-kicker lv-card__kicker">
        {isPractice ? "Practice" : `Level ${levelLabel(lesson)}`} · {COURSES[lesson.subject].title}
      </span>
      {/* The level's picture, on paper. */}
      <span className="lv-card__art l-paper">
        <GlyphRow s={lesson.emoji} size={108} className="l-bob" />
      </span>
      <p className="lv-card__title">{lesson.title}</p>
      <div className="lv-card__chips">
        {boss && (
          <span className="lv-chip lv-chip--boss l-stamp">
            <Glyph e="🐙" size={26} /> Boss level
          </span>
        )}
        {lesson.kind === "review" && (
          <span className="lv-chip lv-chip--review l-stamp">
            <Glyph e="🗺️" size={26} /> Treasure review
          </span>
        )}
        {items > 0 && (
          <span className="lv-chip">
            <Target className="h-[18px] w-[18px]" strokeWidth={2.3} aria-hidden /> {items} challenge{items === 1 ? "" : "s"}
          </span>
        )}
        <span className="lv-chip lv-chip--stars" role="img" aria-label="Three stars to win">
          {[0, 1, 2].map((k) => (
            <Star key={k} className="l-star-in h-[18px] w-[18px]" strokeWidth={2.3} style={{ animationDelay: `${250 + k * 140}ms` }} aria-hidden />
          ))}
        </span>
      </div>
      {!!lesson.unlocks?.length && (
        <span className="lv-chip lv-chip--prize l-rise">
          <span className="l-paper flex h-8 w-8 items-center justify-center rounded-full">
            <InstrumentPic id={unlockPicOf(lesson.unlocks[0])} size={24} />
          </span>
          Studio prize: {lesson.unlocks.map(powerName).join(", ")}
        </span>
      )}
      {lesson.intro && (
        <p className="lv-card__story l-paper l-rise">
          <ScrollText className="h-6 w-6 shrink-0 text-[var(--l-gold-ink)]" strokeWidth={2.1} aria-hidden />
          <span>{lesson.intro}</span>
        </p>
      )}
      {onGo && (
        <Chunk tone="green" onClick={() => (sfx("pick"), onGo())} className="l-pop-in l-pulse mt-1 flex h-16 items-center gap-2.5 rounded-full px-10 font-display text-[23px] font-extrabold">
          <Play className="h-6 w-6 fill-current" /> Let&apos;s go
        </Chunk>
      )}
    </div>
  );
}
