"use client";

import { Glyph, GlyphRow, WithGlyphs } from "./art/Glyph";
import { useEffect, useRef, useState } from "react";
import { Medal, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Band } from "@/lib/learn/types";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { note, sfx, buzz } from "@/lib/learn/sfx";
import { Shape } from "./acts/Visual";
import { GameBoard, GameHud, GameTopic } from "./GameHud";
import { Chunk, LearnHead, ShellIcon } from "./kit";
import { AnimalGroups, BiggerWins, BinaryBlitz, BugSquash, CoinCounter, LoopSpotter, MakeTen, NumberHop, Opposites, PySpeed, RhymeTime, RobotPath, SinkFloat, WordRocket } from "./ArcadeGames";
import { NoteNinja, PitchPirates, RhythmRush, SimonSea } from "./music/games/MusicGames";

// The Brain Gym: short, fun workouts for the skills behind all learning — holding things in mind
// (working memory), stopping yourself (inhibitory control), switching rules (flexible thinking),
// seeing amounts at a glance, and fact fluency. Each round is under a minute, scored against
// your own best (beating your past self, not other kids). A few rounds a day pay shells.
// Honest framing: these are practice for focus and memory, not magic IQ boosters — the deep
// learning lives in the lessons, the spacing and the review.
//
// The Game Arcade around it adds learning games by subject (numbers, words, code, science) —
// quick fluency rounds with the same rules: under a minute, beat your own best.

export type GymGame = "lights" | "fish" | "switch" | "count" | "grid" | "ten" | "bigger" | "hop" | "coins" | "rocket" | "rhyme" | "opposites" | "bits" | "bugsquash" | "robot" | "loopspot" | "pyspeed" | "sinkfloat" | "animals" | "rush" | "simon" | "ninja" | "pirates";
export type ArcadeCat = "brain" | "numbers" | "words" | "code" | "science" | "music";
export const ARCADE_CATS: { id: ArcadeCat; label: string; emoji: string }[] = [
  { id: "brain", label: "Brain", emoji: "🧠" },
  { id: "numbers", label: "Numbers", emoji: "🔢" },
  { id: "words", label: "Words", emoji: "🔤" },
  { id: "code", label: "Code", emoji: "💻" },
  { id: "science", label: "Science", emoji: "🔬" },
  { id: "music", label: "Music", emoji: "🎵" },
];
export const GYM: { id: GymGame; cat: ArcadeCat; name: string; emoji: string; skill: string; how: string; /** How it plays for the youngest, when that's different (said and shown). */ howLittle?: string; introLittle?: string; color: string; intro: string; bands?: Band[] }[] = [
  { id: "lights", cat: "brain", name: "Lighthouse Lights", emoji: "💡", skill: "Memory", how: "Watch the lights flash, then tap them in the same order.", color: "#ffc83d", intro: SAY.gymLights },
  { id: "fish", cat: "brain", name: "Fish or Shark?", emoji: "🐟", skill: "Focus", how: "Tap every fish. Leave the sharks alone.", color: "#1cb0f6", intro: SAY.gymFish },
  { id: "switch", cat: "brain", name: "Switch", emoji: "🔀", skill: "Flexible thinking", how: "Sort each card by color or by shape. Watch the rule: it switches.", color: "#8b6cff", intro: SAY.gymSwitch },
  { id: "count", cat: "brain", name: "Quick Count", emoji: "⚡", skill: "Number sense", how: "How many? Look fast, then tap the answer.", color: "#3ccf6e", intro: SAY.gymCount },
  { id: "grid", cat: "brain", name: "Star Grid", emoji: "✨", skill: "Picture memory", how: "Remember where the stars light up, then tap those spots.", color: "#ff9149", intro: SAY.gymGrid },
  { id: "ten", cat: "numbers", name: "Make Ten", emoji: "🔟", skill: "Number bonds", how: "Tap two bubbles that add up to the goal number.", color: "#ff6aa2", intro: SAY.gameTen },
  { id: "bigger", cat: "numbers", name: "Bigger Wins", emoji: "⚖️", skill: "Comparing", how: "Two numbers. Tap the bigger one, fast.", color: "#8b6cff", intro: SAY.gameBigger },
  { id: "hop", cat: "numbers", name: "Number Line Hop", emoji: "📏", skill: "Estimation", how: "Tap where the number belongs on the line. Closer = more stars.", color: "#22c59b", intro: SAY.gameHop },
  { id: "coins", cat: "numbers", name: "Coin Counter", emoji: "🪙", skill: "Money", how: "Count the coins and tap the total.", color: "#ffc83d", intro: SAY.gameCoins },
  { id: "rocket", cat: "words", name: "Word Rocket", emoji: "🚀", skill: "Reading", how: "Listen to the word, then tap the right rocket.", color: "#1cb0f6", intro: SAY.gameRocket },
  { id: "rhyme", cat: "words", name: "Rhyme Time", emoji: "🎵", skill: "Rhyming", how: "Tap every picture that rhymes with the word.", color: "#ff9149", intro: SAY.gameRhyme, bands: ["little", "middle"] },
  { id: "opposites", cat: "words", name: "Opposites", emoji: "🔄", skill: "Vocabulary", how: "Tap the word that means the opposite.", color: "#8b6cff", intro: SAY.gameOpposites, bands: ["middle", "big"] },
  { id: "bits", cat: "code", name: "Binary Blitz", emoji: "💡", skill: "Binary", how: "Turn on lights to make the number. How many can you make?", color: "#ffc83d", intro: SAY.gameBits },
  { id: "bugsquash", cat: "code", name: "Bug Squash", emoji: "🐞", skill: "Debugging", how: "One arrow in the program is wrong. Find it and squash it.", color: "#ff5d5d", intro: SAY.gameBugs },
  { id: "robot", cat: "code", name: "Robot Path", emoji: "🤖", skill: "Sequencing", how: "Three programs. Which one gets the robot to the star? Trace each step.", color: "#1cb0f6", intro: SAY.gameRobot },
  { id: "loopspot", cat: "code", name: "Loop Spotter", emoji: "🔁", skill: "Loops", how: "Find the part that repeats. Which loop makes the pattern?", color: "#ff9149", intro: SAY.gameLoops },
  { id: "pyspeed", cat: "code", name: "Python Speed Run", emoji: "🐍", skill: "Reading code", how: "One line of real Python. Tap what it prints, fast.", color: "#22c59b", intro: SAY.gamePython, bands: ["big"] },
  { id: "sinkfloat", cat: "science", name: "Sink or Float?", emoji: "⛵", skill: "Science", how: "Will it sink or float? Decide fast!", color: "#1cb0f6", intro: SAY.gameFloat },
  { id: "animals", cat: "science", name: "Animal Groups", emoji: "🐾", skill: "Life science", how: "Put each animal in its group.", color: "#3ccf6e", intro: SAY.gameAnimals },
  { id: "rush", cat: "music", name: "Rhythm Rush", emoji: "🥁", skill: "Rhythm", how: "Notes fall to the beat of the song. Tap the drum just as each one reaches the line.", color: "#ff6fb5", intro: SAY.gameRush },
  { id: "simon", cat: "music", name: "Simon Sea", emoji: "🐚", skill: "Musical memory", how: "Listen to the shells sing, then play their tune back. It grows every round.", color: "#22c59b", intro: SAY.gameSimon },
  { id: "ninja", cat: "music", name: "Note Ninja", emoji: "🎼", skill: "Reading notes", how: "Name each note on the staff as fast as you can.", howLittle: "A bell rings. Tap the bell that sang.", color: "#8b6cff", intro: SAY.gameNinja, introLittle: SAY.gameNinjaLittle },
  { id: "pirates", cat: "music", name: "Pitch Pirates", emoji: "🏴‍☠️", skill: "Pitch", how: "Two chests sing two notes. Was the second one higher or lower?", color: "#ff9149", intro: SAY.gamePitch },
];
export const GYM_PAID_PER_DAY = 3;
export const gymShells = (score: number) => Math.min(15, 5 + Math.floor(score / 2));

// Randomness lives out here (module helpers), never in render.
const rand = (n: number) => Math.floor(Math.random() * n);
const coin = (p: number) => Math.random() < p;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const randomCard = (): Card => ({ shape: coin(0.5) ? "heart" : "star", color: coin(0.5) ? "red" : "blue" });
type Question = { n: number; show: "dots" | "fact"; label: string; answer: number };
function makeQuestion(band: Band): Question {
  if (band === "little") {
    const n = 1 + rand(6);
    return { n, show: "dots", label: "", answer: n };
  }
  if (band === "middle") {
    const a = 1 + rand(10);
    const b = 1 + rand(10);
    return coin(0.6) ? { n: 0, show: "fact", label: `${a} + ${b}`, answer: a + b } : { n: 0, show: "fact", label: `${a + b} − ${b}`, answer: a };
  }
  const a = 2 + rand(9);
  const b = 2 + rand(9);
  return coin(0.65) ? { n: 0, show: "fact", label: `${a} × ${b}`, answer: a * b } : { n: 0, show: "fact", label: `${a * b} ÷ ${b}`, answer: a };
}

export function BrainGym({ band, bests, paidToday, reduced, onBack, onResult }: { band: Band; bests: Record<string, number>; paidToday: number; reduced: boolean; onBack: () => void; onResult: (game: GymGame, score: number, shells: number) => void }) {
  const [game, setGame] = useState<GymGame | null>(null);
  const [cat, setCat] = useState<ArcadeCat>("brain");
  const [phase, setPhase] = useState<"intro" | "play" | "done">("intro");
  const [score, setScore] = useState(0);
  const [paid, setPaid] = useState(0);
  const g = GYM.find((x) => x.id === game);

  useEffect(() => {
    void say(SAY.arcade);
  }, []);

  const finish = (s: number) => {
    const shells = s > 0 && paidToday < GYM_PAID_PER_DAY ? gymShells(s) : 0;
    setScore(s);
    setPaid(shells);
    setPhase("done");
    const record = s > (bests[game!] ?? 0);
    sfx(record ? "levelup" : "goal");
    if (record) window.setTimeout(() => void say(SAY.newRecord), 400);
    onResult(game!, s, shells);
  };

  if (!g)
    return (
      <div className="l-page">
        <LearnHead
          onBack={() => (sfx("tap"), onBack())}
          mark={<Glyph e="🕹️" size={38} />}
          tone="var(--l-coral)"
          title="Game Arcade"
          sub={`Beat your own best. ${paidToday < GYM_PAID_PER_DAY ? `${GYM_PAID_PER_DAY - paidToday} shell round${GYM_PAID_PER_DAY - paidToday === 1 ? "" : "s"} left today` : "Shell rounds are done for today: play for records"}`}
        />
        <div className="l-tabs" role="tablist" aria-label="Kinds of games">
          {ARCADE_CATS.map((c) => (
            <Chunk key={c.id} role="tab" aria-selected={cat === c.id} tone={cat === c.id ? "white" : "glass"} onClick={() => (sfx("tap"), setCat(c.id))} className="l-tab">
              <GlyphRow s={c.emoji ?? ""} size={28} /> {c.label}
            </Chunk>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GYM.filter((x) => x.cat === cat && (!x.bands || x.bands.includes(band))).map((x, i) => (
            <Chunk
              key={x.id}
              tone="glass"
              onClick={() => {
                sfx("pick");
                setGame(x.id);
                setPhase("intro");
                void say(band === "little" && x.introLittle ? x.introLittle : x.intro);
              }}
              className="l-game l-rise"
              style={{ animationDelay: `${i * 45}ms`, "--tone": x.color } as React.CSSProperties}
            >
              <span className="flex w-full items-center justify-between gap-3">
                <span className="l-game__mark">
                  <GlyphRow s={x.emoji} size={46} />
                </span>
                <span className="l-game__skill">{x.skill}</span>
              </span>
              <span className="l-game__name">{x.name}</span>
              <span className="l-game__how">{band === "little" && x.howLittle ? x.howLittle : x.how}</span>
              <span className="l-game__best">
                <Medal className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden /> Best: <b>{bests[x.id] ?? "none yet"}</b>
              </span>
            </Chunk>
          ))}
        </div>
      </div>
    );

  return (
    <div className="fixed inset-0 z-[45] flex flex-col" style={{ background: "var(--l-bg)" }}>
      <div className="px-5 pt-4 sm:px-8">
        <LearnHead
          onBack={() => (sfx("tap"), setGame(null))}
          backLabel="Leave the game"
          mark={<GlyphRow s={g.emoji} size={38} />}
          tone={g.color}
          title={g.name}
          sub={g.skill}
          right={
            <span className="l-pill" role="img" aria-label={`Your best is ${bests[g.id] ?? 0}`}>
              <Medal className="h-5 w-5 text-[var(--l-gold)]" strokeWidth={2.2} aria-hidden />
              <span className="text-[18px]" aria-hidden>
                Best <b className="tabular-nums">{bests[g.id] ?? 0}</b>
              </span>
            </span>
          }
        />
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-5">
        {phase === "intro" && (
          <div className="l-pop-in l-panel l-game-card" style={{ "--tone": g.color } as React.CSSProperties}>
            <span className="l-game-card__mark">
              <GlyphRow s={g.emoji ?? ""} size={92} />
            </span>
            <p className="l-kicker">How to play</p>
            <p className="text-balance font-display text-[24px] font-bold leading-snug text-[var(--l-ink)]">{band === "little" && g.howLittle ? g.howLittle : g.how}</p>
            <Chunk tone="green" onClick={() => (sfx("pick"), void say(SAY.ready), setPhase("play"))} className="mt-1 flex h-[68px] w-64 items-center justify-center gap-2 rounded-full font-display text-[26px] font-extrabold">
              <Play className="h-6 w-6 fill-current" strokeWidth={0} aria-hidden /> Play
            </Chunk>
          </div>
        )}
        {phase === "play" && g.id === "lights" && <Lights band={band} onEnd={finish} />}
        {phase === "play" && g.id === "fish" && <FishShark band={band} reduced={reduced} onEnd={finish} />}
        {phase === "play" && g.id === "switch" && <Switch band={band} onEnd={finish} />}
        {phase === "play" && g.id === "count" && <QuickCount band={band} onEnd={finish} />}
        {phase === "play" && g.id === "grid" && <StarGrid band={band} onEnd={finish} />}
        {phase === "play" && g.id === "ten" && <MakeTen band={band} onEnd={finish} />}
        {phase === "play" && g.id === "bigger" && <BiggerWins band={band} onEnd={finish} />}
        {phase === "play" && g.id === "hop" && <NumberHop band={band} onEnd={finish} />}
        {phase === "play" && g.id === "coins" && <CoinCounter band={band} onEnd={finish} />}
        {phase === "play" && g.id === "rocket" && <WordRocket band={band} onEnd={finish} />}
        {phase === "play" && g.id === "rhyme" && <RhymeTime band={band} onEnd={finish} />}
        {phase === "play" && g.id === "opposites" && <Opposites band={band} onEnd={finish} />}
        {phase === "play" && g.id === "bits" && <BinaryBlitz band={band} onEnd={finish} />}
        {phase === "play" && g.id === "bugsquash" && <BugSquash band={band} onEnd={finish} />}
        {phase === "play" && g.id === "robot" && <RobotPath band={band} onEnd={finish} />}
        {phase === "play" && g.id === "loopspot" && <LoopSpotter band={band} onEnd={finish} />}
        {phase === "play" && g.id === "pyspeed" && <PySpeed band={band} onEnd={finish} />}
        {phase === "play" && g.id === "sinkfloat" && <SinkFloat band={band} onEnd={finish} />}
        {phase === "play" && g.id === "animals" && <AnimalGroups band={band} onEnd={finish} />}
        {phase === "play" && g.id === "rush" && <RhythmRush band={band} onEnd={finish} />}
        {phase === "play" && g.id === "simon" && <SimonSea band={band} onEnd={finish} />}
        {phase === "play" && g.id === "ninja" && <NoteNinja band={band} onEnd={finish} />}
        {phase === "play" && g.id === "pirates" && <PitchPirates band={band} onEnd={finish} />}
        {phase === "done" && (
          <div className="l-pop-in l-panel l-game-card" style={{ "--tone": g.color } as React.CSSProperties}>
            <p className="l-kicker">Your score</p>
            <p className="font-display text-[88px] font-extrabold leading-none tabular-nums text-[var(--l-ink)]">{score}</p>
            {score > (bests[g.id] ?? 0) ? (
              <p className="l-pop-in flex items-center gap-2 rounded-full bg-[var(--l-gold)] px-5 py-2 font-display text-[22px] font-extrabold text-[#4a3200]">
                <Medal className="h-6 w-6" strokeWidth={2.4} aria-hidden /> New record
              </p>
            ) : (
              <p className="font-display text-[18px] font-semibold text-[var(--l-ink-2)]">{bests[g.id] ? `Your best is ${bests[g.id]}. Try again to beat it.` : "Play again to get your first points."}</p>
            )}
            {paid > 0 && (
              <p className="flex items-center gap-2 font-display text-2xl font-extrabold text-[var(--l-ink)]">
                <ShellIcon size={32} /> +{paid} shells
              </p>
            )}
            <div className="flex gap-3">
              <Chunk tone="green" onClick={() => (sfx("pick"), setPhase("play"))} className="flex h-16 items-center gap-2 rounded-full px-8 font-display text-[22px] font-extrabold">
                <RotateCcw className="h-5 w-5" strokeWidth={2.6} aria-hidden /> Play again
              </Chunk>
              <Chunk tone="glass" onClick={() => (sfx("tap"), setGame(null))} className="flex h-16 items-center rounded-full px-6 font-display text-[19px] font-bold">
                Other games
              </Chunk>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** A countdown bar for timed games. */
export function useClock(seconds: number, onEnd: () => void) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const l = Math.max(0, seconds - (performance.now() - t0) / 1000);
      setLeft(l);
      if (l <= 0) {
        window.clearInterval(id);
        end.current();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [seconds]);
  return left;
}
// ── Lighthouse Lights: copy a growing sequence ─────────────────────────────────────────────
const LIGHTS = [
  { c: "#ff5d5d", n: "C" },
  { c: "#3fa9ff", n: "E" },
  { c: "#3ccf6e", n: "G" },
  { c: "#ffc83d", n: "A" },
];
function Lights({ band, onEnd }: { band: Band; onEnd: (score: number) => void }) {
  const [seq, setSeq] = useState<number[]>(() => Array.from({ length: band === "little" ? 2 : 3 }, () => rand(4)));
  const [lit, setLit] = useState<number | null>(null);
  const [showing, setShowing] = useState(true);
  const [pos, setPos] = useState(0);
  const [best, setBest] = useState(0);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((t) => window.clearTimeout(t));
  }, []);
  useEffect(() => {
    // Play the sequence (`showing` is already on: it starts on, and a finished round turns it on).
    const step = Math.max(380, 650 - seq.length * 25);
    seq.forEach((k, i) => {
      timers.current.push(window.setTimeout(() => (setLit(k), note(LIGHTS[k].n, 0.4)), 700 + i * step));
      timers.current.push(window.setTimeout(() => setLit(null), 700 + i * step + step * 0.7));
    });
    timers.current.push(window.setTimeout(() => (setShowing(false), setPos(0)), 700 + seq.length * step));
  }, [seq]);
  const tap = (k: number) => {
    if (showing) return;
    note(LIGHTS[k].n, 0.35);
    setLit(k);
    timers.current.push(window.setTimeout(() => setLit(null), 220));
    if (seq[pos] !== k) {
      buzz([0, 40, 60, 40]);
      sfx("soft-fail");
      timers.current.push(window.setTimeout(() => onEnd(best), 700));
      return;
    }
    if (pos + 1 === seq.length) {
      const b = seq.length;
      setBest(b);
      sfx("star");
      timers.current.push(window.setTimeout(() => setSeq((s) => [...s, rand(4)]), 600));
      setShowing(true);
    } else setPos(pos + 1);
  };
  return (
    <div className="l-run gap-4">
      <GameHud score={best}>
        <GameTopic e={showing ? "👀" : "👆"}>{showing ? "Watch the lights" : "Your turn"}</GameTopic>
      </GameHud>
      <GameBoard>
      <div className="grid grid-cols-2 gap-5">
        {LIGHTS.map((l, k) => (
          <button key={k} type="button" onClick={() => tap(k)} className="h-[186px] w-[186px] rounded-[44px] transition-all duration-150" style={{ background: lit === k ? `radial-gradient(circle at 50% 38%, color-mix(in srgb, #ffffff 46%, ${l.c}), ${l.c} 72%)` : `linear-gradient(180deg, color-mix(in srgb, ${l.c} 48%, #0d1829), color-mix(in srgb, ${l.c} 34%, #0d1829))`, transform: lit === k ? "scale(1.05)" : "none", boxShadow: lit === k ? `0 0 60px 8px color-mix(in srgb, ${l.c} 70%, transparent)` : "0 8px 0 rgba(0,0,0,0.2)" }} aria-label={`Light ${k + 1}`} />
        ))}
      </div>
      </GameBoard>
    </div>
  );
}

// ── Fish or Shark: tap fish, hold back on sharks ───────────────────────────────────────────
type Pop = { id: number; x: number; y: number; shark: boolean; e: string };
function FishShark({ band, reduced, onEnd }: { band: Band; reduced: boolean; onEnd: (score: number) => void }) {
  const total = 40;
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const [pops, setPops] = useState<Pop[]>([]);
  const [flash, setFlash] = useState<{ id: number; ok: boolean } | null>(null);
  const left = useClock(total, () => onEnd(Math.max(0, scoreRef.current)));
  const nextId = useRef(1);
  useEffect(() => {
    let alive = true;
    const spawn = () => {
      if (!alive) return;
      const elapsed = total - left;
      const shark = coin(band === "little" ? 0.2 : 0.3);
      const id = nextId.current++;
      const p: Pop = { id, x: between(8, 92), y: between(14, 80), shark, e: shark ? "🦈" : ["🐟", "🐠", "🐡"][rand(3)] };
      setPops((ps) => [...ps.slice(-5), p]);
      const life = Math.max(band === "little" ? 1100 : 800, 1500 - elapsed * 15);
      window.setTimeout(() => setPops((ps) => ps.filter((q) => q.id !== id)), life);
      window.setTimeout(spawn, Math.max(band === "little" ? 650 : 450, 950 - elapsed * 12));
    };
    const t = window.setTimeout(spawn, 500);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
    // Spawning loop runs for the round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tap = (p: Pop) => {
    setPops((ps) => ps.filter((q) => q.id !== p.id));
    if (p.shark) {
      scoreRef.current -= 1;
      buzz([0, 50, 40, 50]);
      sfx("bump");
    } else {
      scoreRef.current += 1;
      sfx("pop");
    }
    setScore(scoreRef.current);
    setFlash({ id: p.id, ok: !p.shark });
  };
  return (
    <div className="flex h-full w-full max-w-[1040px] flex-col items-center gap-5">
      <GameHud score={score} left={left} total={total} flash={flash ? { ok: flash.ok, k: flash.id } : null}>
        <GameTopic e="🐟">Tap the fish, not the sharks</GameTopic>
      </GameHud>
      <div className="reef-tank relative w-full flex-1 overflow-hidden rounded-[34px]">
        {pops.map((p) => (
          <button key={p.id} type="button" onClick={() => tap(p)} className={cn("absolute -translate-x-1/2 -translate-y-1/2", !reduced && "l-pop-in")} style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-label={p.shark ? "shark" : "fish"}>
            <Glyph e={p.e} size={96} />
          </button>
        ))}
        {flash && (
          <span key={flash.id} className="l-float-num pointer-events-none absolute left-1/2 top-6 font-display text-4xl font-extrabold" style={{ color: flash.ok ? "#fff" : "#ffb3a8" }}>
            <WithGlyphs text={flash.ok ? "+1" : "−1 🦈"} size={44} />
          </span>
        )}
      </div>
    </div>
  );
}

// ── Switch!: sort by color, then by shape (the rule switches) ──────────────────────────────
type Card = { shape: "heart" | "star"; color: "red" | "blue" };
const COLORS = { red: "#ff5d5d", blue: "#3fa9ff" };
function Switch({ band, onEnd }: { band: Band; onEnd: (score: number) => void }) {
  const total = 45;
  const [rule, setRule] = useState<"color" | "shape">("color");
  const [card, setCard] = useState<Card>(randomCard);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const [count, setCount] = useState(0);
  const [shake, setShake] = useState(0);
  const left = useClock(total, () => onEnd(scoreRef.current));
  const every = band === "little" ? 6 : band === "middle" ? 5 : 4;
  // Left bin = red / heart, right bin = blue / star.
  const pick = (side: "left" | "right") => {
    const right = rule === "color" ? (card.color === "red" ? "left" : "right") : card.shape === "heart" ? "left" : "right";
    if (side === right) {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      sfx("snap");
    } else {
      // A wrong sort costs a point, so tapping left-right-left can't climb the score.
      scoreRef.current = Math.max(0, scoreRef.current - 1);
      setScore(scoreRef.current);
      setShake((s) => s + 1);
      sfx("wrong");
      buzz(30);
    }
    const n = count + 1;
    setCount(n);
    if (n % every === 0 || (band === "big" && coin(0.12))) {
      setRule((r) => (r === "color" ? "shape" : "color"));
      sfx("whoosh");
    }
    setCard(randomCard());
  };
  useEffect(() => {
    void say(rule === "color" ? SAY.gymByColor : SAY.gymByShape);
  }, [rule]);
  return (
    <div className="l-run gap-4">
      <GameHud score={score} left={left} total={total}>
        <span key={rule} className="l-pop-in">
          <GameTopic e={rule === "color" ? "🎨" : "🔷"} big>
            Sort by {rule === "color" ? "color" : "shape"}
          </GameTopic>
        </span>
      </GameHud>
      <GameBoard>
      <div key={`${count}:${shake}`} className={cn("l-paper rounded-[32px] p-5", shake ? "l-shake" : "l-pop-in")}>
        <Shape shape={card.shape} color={COLORS[card.color]} px={150} />
      </div>
      <div className="grid w-full max-w-[760px] grid-cols-2 gap-5">
        {(["left", "right"] as const).map((side) => (
          <Chunk key={side} tone="white" onClick={() => pick(side)} className="flex h-[150px] items-center justify-center gap-4">
            <Shape shape={side === "left" ? "heart" : "star"} color={side === "left" ? COLORS.red : COLORS.blue} px={90} />
            <span className="font-display text-xl font-extrabold text-[var(--l-ink-2)]">{side === "left" ? (rule === "color" ? "Red" : "Hearts") : rule === "color" ? "Blue" : "Stars"}</span>
          </Chunk>
        ))}
      </div>
      </GameBoard>
    </div>
  );
}

// ── Quick Count: dots at a glance (little) · fact sprint (bigger) ──────────────────────────
function QuickCount({ band, onEnd }: { band: Band; onEnd: (score: number) => void }) {
  const total = band === "little" ? 40 : 50;
  const [q, setQ] = useState(() => makeQuestion(band));
  const [visible, setVisible] = useState(true);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const [shake, setShake] = useState(0);
  const [locked, setLocked] = useState(false);
  const left = useClock(total, () => onEnd(scoreRef.current));
  const [opts, setOpts] = useState<number[]>(() => optionsFor(q.answer));
  const dots = Array.from({ length: q.show === "dots" ? q.n : 0 }, (_, i) => ({ x: 18 + ((i * 47) % 64), y: 18 + ((i * 29) % 64) }));
  useEffect(() => {
    if (q.show !== "dots") return;
    const t = window.setTimeout(() => setVisible(false), 1200);
    return () => window.clearTimeout(t);
  }, [q]);
  const answer = (v: number) => {
    if (locked) return;
    if (v === q.answer) {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      sfx("correct", Math.min(8, scoreRef.current));
      const nq = makeQuestion(band);
      setQ(nq);
      setVisible(true);
      setOpts(optionsFor(nq.answer));
    } else {
      // A miss costs a point and freezes the buttons for a moment: tapping all three is slower
      // than looking.
      scoreRef.current = Math.max(0, scoreRef.current - 1);
      setScore(scoreRef.current);
      setShake((s) => s + 1);
      sfx("wrong");
      setLocked(true);
      window.setTimeout(() => setLocked(false), 700);
    }
  };
  return (
    <div className="l-run gap-4">
      <GameHud score={score} left={left} total={total}>
        <GameTopic e="⚡">{q.show === "dots" ? "How many?" : "What's the answer?"}</GameTopic>
      </GameHud>
      <GameBoard>
      <div key={`${score}:${shake}`} className={cn("flex h-[230px] w-[360px] items-center justify-center rounded-[34px] bg-white", shake ? "l-shake" : "l-pop-in")}>
        {q.show === "dots" ? (
          <div className="relative h-[190px] w-[300px]">
            {visible ? dots.map((d, i) => <span key={i} className="absolute h-12 w-12 rounded-full bg-[var(--l-coral)] shadow-[inset_0_-5px_0_rgba(0,0,0,0.15)]" style={{ left: `${d.x}%`, top: `${d.y}%` }} />) : <span className="flex h-full items-center justify-center font-display text-6xl font-extrabold text-[var(--l-ink)]/25">?</span>}
          </div>
        ) : (
          <span className="font-display text-[72px] font-extrabold tabular-nums text-[var(--l-ink)]">{q.label}</span>
        )}
      </div>
      <div className="grid w-full max-w-[720px] grid-cols-3 gap-4">
        {opts.map((v) => (
          <Chunk key={v} tone="white" onClick={() => answer(v)} className="flex h-[110px] items-center justify-center font-display text-[52px] font-extrabold tabular-nums text-[var(--l-ink)]">
            {v}
          </Chunk>
        ))}
      </div>
      </GameBoard>
    </div>
  );
}
function optionsFor(a: number): number[] {
  const set = new Set([a]);
  while (set.size < 3) {
    const d = (1 + rand(3)) * (coin(0.5) ? -1 : 1);
    if (a + d >= 0) set.add(a + d);
  }
  return [...set].sort((x, y) => x - y);
}

// ── Star Grid: remember where the stars were ───────────────────────────────────────────────
/** n distinct cells of a size×size grid. */
function pickCells(size: number, n: number): number[] {
  const s: number[] = [];
  while (s.length < Math.min(n, size * size - 1)) {
    const k = rand(size * size);
    if (!s.includes(k)) s.push(k);
  }
  return s;
}

function StarGrid({ band, onEnd }: { band: Band; onEnd: (score: number) => void }) {
  const size = band === "little" ? 3 : 4;
  const [round, setRound] = useState(() => ({ k: 0, stars: pickCells(size, band === "little" ? 2 : 3) }));
  const [showing, setShowing] = useState(true);
  const [picked, setPicked] = useState<number[]>([]);
  const [lives, setLives] = useState(2);
  const [best, setBest] = useState(0);
  const stars = round.stars;
  // Each round: show the stars, then hide them.
  useEffect(() => {
    const t = window.setTimeout(() => setShowing(false), 1200 + round.stars.length * 250);
    return () => window.clearTimeout(t);
  }, [round]);
  const next = (count: number) => {
    setPicked([]);
    setShowing(true);
    setRound((r) => ({ k: r.k + 1, stars: pickCells(size, count) }));
  };
  const tap = (i: number) => {
    if (showing || picked.includes(i)) return;
    if (!stars.includes(i)) {
      sfx("wrong");
      buzz(40);
      if (lives <= 1) return onEnd(best);
      setLives((l) => l - 1);
      next(stars.length);
      return;
    }
    sfx("pop");
    const now = [...picked, i];
    setPicked(now);
    if (now.length === stars.length) {
      sfx("star");
      setBest(stars.length);
      window.setTimeout(() => next(stars.length + 1), 500);
    }
  };
  return (
    <div className="l-run gap-4">
      <GameHud
        score={best}
        extra={
          <span className="flex items-center gap-1" role="img" aria-label={`${lives} ${lives === 1 ? "try" : "tries"} left`}>
            {Array.from({ length: lives }, (_, k) => (
              <Glyph key={k} e="❤️" size={30} />
            ))}
          </span>
        }
      >
        <GameTopic e={showing ? "👀" : "👆"}>{showing ? "Remember the stars" : "Where were they?"}</GameTopic>
      </GameHud>
      <GameBoard>
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {Array.from({ length: size * size }, (_, i) => {
          const isStar = stars.includes(i);
          const on = (showing && isStar) || picked.includes(i);
          return (
            <button key={i} type="button" onClick={() => tap(i)} className={cn("flex h-[104px] w-[104px] items-center justify-center rounded-[26px] transition-colors duration-200", on ? "bg-[var(--l-gold)]" : "bg-[rgba(214,228,245,0.1)] shadow-[inset_0_0_0_1.5px_rgba(214,228,245,0.2)] active:bg-[rgba(214,228,245,0.2)]")} aria-label={`Spot ${i + 1}`}>
              {on ? <Glyph e="⭐" size={70} className="l-pop-in" /> : null}
            </button>
          );
        })}
      </div>
      </GameBoard>
    </div>
  );
}
