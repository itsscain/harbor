"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, ChevronDown, Lock, Minus, Pencil, Play, Plus, RotateCcw, Save, Square, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { onColor } from "@/lib/kiosk/colors";
import { bandOf, type GradeId } from "@/lib/learn/types";
import type { KidLearn } from "@/lib/learn/progress";
import type { BoatLook } from "@/lib/learn/meta";
import type { DrumId, InstId } from "@/lib/learn/mus/types";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { SAY } from "@/lib/learn/script";
import { DRUMS, INSTRUMENTS } from "@/lib/learn/mus/catalog";
import { NOTE_ORDER, grooveName, powerName, studioPowers, unlockedWhere, type Powers } from "@/lib/learn/mus/powers";
import { GROOVES, type ChordStyle, type Groove } from "@/lib/learn/mus/score";
import { SCALES, noteColor, noteName, scale as scaleOf, tempoWord, type ScaleKind } from "@/lib/learn/mus/theory";
import { SECTION_IDS, SECTION_PARTS, SLOTS_PER_BAR, STEPS_PER_BAR, chordTonesAt, loopScore, newSong, sectionAtBeat, songIsEmpty, songMode, songScoreOf, type SectionId, type StudioSong } from "@/lib/learn/mus/song";
import { playDrum, playNote } from "@/lib/learn/mus/synth";
import { Chunk } from "../../kit";
import { Glyph } from "../../art/Glyph";
import { usePlayer } from "../kit/player";
import { useShortScreen } from "../kit/layout";
import { Fill, InstrumentPic, PlayButton, SoundOffNote } from "../kit/kit";
import { BeatGrid, beatBoardMin } from "../kit/BeatGrid";
import { MelodyGrid } from "../kit/MelodyGrid";
import { ChordStrip, playChord } from "../kit/ChordStrip";
import { Concert } from "./Concert";
import { MySongs } from "./MySongs";
import { NamePicker, coverPic, randomTitle } from "./NamePicker";

// The Studio — where kids make their own songs with everything they've learned. A beat (the Beat
// Lab grid), a tune (the note grid, in the notes and scales they've met), chords and a bass line, words,
// and the order of the song's sections — then a concert on their boat for their aquarium friends.
// It grows as they learn: every drum, note, instrument, scale, groove and tool here is unlocked by
// passing a music level (lib/learn/mus/powers.ts). Songs are kept in My Songs and sync home, so a
// grown-up can hear them on their phone.

export type StudioProps = {
  kid: KidLearn;
  grade: GradeId;
  look: BoatLook;
  reduced: boolean;
  /** Aquarium friends who come to the concert (creature id + how big it's grown). */
  audience: { id: string; scale: number }[];
  onBack: () => void;
  onSave: (song: StudioSong) => void;
  onDelete: (id: string) => void;
  /** Open on this tab (the finish screen's "try it in the Studio" goes straight to what was unlocked). */
  tab?: StudioTab;
};

type Tab = "beat" | "tune" | "chords" | "words" | "song" | "songs";
export type StudioTab = Tab;
/** The tab where a new unlock lives. */
export function studioTabFor(keys: string[] = []): StudioTab {
  const k = keys[0] ?? "";
  if (k === "tool:chords" || k === "tool:bass") return "chords";
  if (k === "tool:lyrics") return "words";
  if (k === "tool:sections") return "song";
  if (k.startsWith("note:") || k.startsWith("scale:") || k.startsWith("inst:") || k === "tool:holds" || k === "tool:keys") return "tune";
  return "beat";
}
const freshId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const nowIso = () => new Date().toISOString();
const MAJOR_PALETTE = ["I", "ii", "iii", "IV", "V", "vi"];
const MINOR_PALETTE = ["i", "iv", "v", "VI", "III", "VII"];
const CHORD_INSTS: InstId[] = ["piano", "guitar", "ukulele", "organ", "strings", "pad", "harp", "marimba", "synth", "accordion"];
const STYLES: { id: ChordStyle; label: string }[] = [
  { id: "strum", label: "Strum" },
  { id: "block", label: "Hold" },
  { id: "arp", label: "Ripple" },
  { id: "pulse", label: "Pulse" },
  { id: "pad", label: "Dreamy" },
];
const KEYS = [57, 58, 60, 62, 63, 64, 65, 67];

function starter(p: Powers): StudioSong {
  const rows: DrumId[] = ["kick", "clap", ...(["shaker", "snare", "hat"] as DrumId[]).filter((d) => p.drums.includes(d)).slice(0, 1)];
  return { ...newSong(freshId(), { rows, inst: "bells", scale: "sml", title: randomTitle() }), at: nowIso() };
}
/** The melody rows for a song: its scale, or (little ones) the solfège notes they've met. */
function melodyPitches(s: StudioSong, p: Powers): number[] {
  if (s.scale !== "sml" && s.scale !== "somi" && s.scale in SCALES) return scaleOf(s.key, s.scale, 1, true);
  const semis = NOTE_ORDER.filter((n) => p.notes.includes(n.syl)).map((n) => n.semis);
  return (semis.length >= 2 ? semis : [4, 7, 9]).map((x) => s.key + x);
}
/** A drum groove squeezed onto the 8-steps-a-bar grid (16ths fold into their 8th). */
function grooveRows(g: Groove, p: Powers): { rows: DrumId[]; grid: string[] } | null {
  const G = GROOVES[g];
  if (G.meter[0] !== 4 && G.meter[0] !== 2) return null;
  const rows: DrumId[] = [];
  const grid: string[] = [];
  for (const [k, pat] of Object.entries(G.rows) as [DrumId, string][]) {
    if (!p.drums.includes(k) && k !== "kick" && k !== "clap") continue;
    let eighths = G.per === 4 ? Array.from({ length: pat.length / 2 }, (_, i) => (pat[i * 2] !== "." || pat[i * 2 + 1] !== "." ? "x" : ".")).join("") : pat;
    while (eighths.length < STEPS_PER_BAR) eighths += eighths;
    rows.push(k);
    grid.push(eighths.slice(0, STEPS_PER_BAR).replace(/X/g, "x"));
  }
  return rows.length ? { rows: rows.slice(0, 6), grid: grid.slice(0, 6) } : null;
}
/** Change a song's loop length, repeating what's there into the new bars. */
function resize(s: StudioSong, bars: 1 | 2 | 4): StudioSong {
  const steps = bars * STEPS_PER_BAR;
  const slots = bars * SLOTS_PER_BAR;
  const rep = <T,>(xs: T[], n: number, empty: T) => Array.from({ length: n }, (_, i) => (xs.length ? xs[i % xs.length] : empty));
  return {
    ...s,
    bars,
    beat: { rows: s.beat.rows, grid: s.beat.grid.map((g) => rep(g.split(""), steps, ".").join("")) },
    melody: { ...s.melody, notes: rep(s.melody.notes, slots, null) },
    chords: { ...s.chords, romans: rep(s.chords.romans, bars, "I") },
  };
}

/** How most songs go: a good place to start from. */
const CLASSIC: SectionId[] = ["intro", "verse", "chorus", "verse", "chorus", "outro"];
const SCALE_NAMES: Record<string, string> = { major: "Major", minor: "Minor", penta: "Pentatonic", minorPenta: "Minor penta", blues: "Blues", dorian: "Dorian", mixolydian: "Mixolydian", lydian: "Lydian", phrygian: "Phrygian", harmonic: "Harmonic minor", chromatic: "All 12" };

/** A board of choices laid over the bench. `done`: it stays open so a child can try a few. */
function PickBoard({ title, done, onClose, children }: { title: string; done?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="l-pickboard__back" />
      <div className="l-pickboard l-paper" role="dialog" aria-label={title}>
        <div className="l-pickboard__head">
          <span className="font-display text-[19px] font-bold text-[var(--l-ink)]">{title}</span>
          <Chunk tone={done ? "green" : "white"} onClick={() => (sfx("tap"), onClose())} className="h-11 rounded-full px-5 font-display text-[16px] font-bold">
            {done ? "Done" : "Close"}
          </Chunk>
        </div>
        <div className="l-pickboard__grid">{children}</div>
      </div>
    </>
  );
}
function PickTile({ id, name, on, onPick }: { id: InstId | DrumId; name: string; on?: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className="l-picktile">
      <InstrumentPic id={id} size={52} />
      {name}
    </button>
  );
}

/** Where a locked tool opens, pointing at the button that was tapped. */
function LockNote({ text, up }: { text: string; up?: boolean }) {
  return (
    <span role="status" data-up={up || undefined} className="l-locknote l-pop-in">
      <Lock className="h-4 w-4 shrink-0 text-[var(--l-gold-ink)]" aria-hidden /> {text}
    </span>
  );
}

export function Studio({ kid, grade, look, reduced, audience, onBack, onSave, onDelete, tab: openOn }: StudioProps) {
  const powers = useMemo(() => studioPowers(grade, (id) => kid.lessons[id]?.stars ?? null), [grade, kid.lessons]);
  const little = bandOf(grade) !== "big";
  // A short wall (1280×720) gets the medium grids, so the whole workbench fits above the play bar.
  const short = useShortScreen();
  const [song, setSong] = useState<StudioSong>(() => kid.songs[0] ?? starter(powers));
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>(() => {
    const t = openOn ?? "beat";
    const need = t === "chords" ? "chords" : t === "words" ? "lyrics" : t === "song" ? "sections" : null;
    return need && !powers.tools.has(need) ? "beat" : t;
  });
  const [naming, setNaming] = useState(false);
  const [concert, setConcert] = useState(false);
  const [page, setPage] = useState(0);
  // The board of choices that's open over the bench (drums to add, an instrument, the key).
  const [board, setBoard] = useState<"drum" | "tune" | "chords" | "key" | null>(null);
  const [whole, setWhole] = useState(false);
  const [savedFlash, setSavedFlash] = useState(0);
  // A locked tool, tapped: say so, and show where it unlocks (sound may be off).
  const [lockHint, setLockHint] = useState<{ tool: string; text: string; k: number } | null>(null);
  // One step back after a tap that replaced work (a groove, new notes, a shorter loop, a drum taken out).
  const [undo, setUndo] = useState<{ song: StudioSong; what: string; k: number } | null>(null);
  const spoken = useRef(new Set<string>());
  const player = usePlayer();
  const has = (tool: string) => powers.tools.has(tool);
  // Leaving by any door (the wall's Home or My Day, the screensaver) keeps the song: whatever
  // isn't kept yet is kept on the way out.
  const live = useRef({ song, dirty });
  const saveRef = useRef(onSave);
  useEffect(() => {
    live.current = { song, dirty };
    saveRef.current = onSave;
  });
  useEffect(
    () => () => {
      // The latest song on the way out (the ref is kept current every render, on purpose).
      const last = live.current;
      if (last.dirty && !songIsEmpty(last.song)) saveRef.current({ ...last.song, at: nowIso() });
    },
    [],
  );

  const playWhole = (s: StudioSong) => {
    setWhole(true);
    player.play(songScoreOf(s), { onEnd: () => setWhole(false) });
  };
  const restart = (next: StudioSong) => {
    const cur = player.current();
    if (!cur || !player.playing) return;
    const b = Math.max(0, cur.beat());
    // The whole song is playing and the order changed: it starts again from the top.
    if (whole && next.sections.length) return playWhole(next);
    setWhole(false);
    player.play(loopScore(next), { loop: true, from: b });
  };
  const update = (fn: (s: StudioSong) => StudioSong) => {
    const next = fn(song);
    setSong(next);
    restart(next);
    setDirty(true);
  };
  const toggle = () => {
    sfx("tap");
    if (player.playing) {
      player.stop();
      setWhole(false);
    } else if (tab === "song" && song.sections.length) playWhole(song);
    else player.play(loopScore(song), { loop: true });
  };
  const keep = (s: StudioSong = song) => {
    if (songIsEmpty(s)) return;
    onSave({ ...s, at: nowIso() });
    setDirty(false);
    live.current = { ...live.current, dirty: false };
  };
  /** A change that replaces work: one tap on Undo puts it back. */
  const replace = (what: string, fn: (s: StudioSong) => StudioSong) => {
    const before = song;
    update(fn);
    if (!songIsEmpty(before)) setUndo((u) => ({ song: before, what, k: (u?.k ?? 0) + 1 }));
  };
  const empty = songIsEmpty(song);
  /** Keep / Concert with nothing made yet: say what to do (a dead button just confuses). */
  const nothingYet = () => {
    sfx("soft-fail");
    void say(SAY.studioBeat);
    setTab("beat");
  };
  useEffect(() => {
    if (!lockHint) return;
    const t = window.setTimeout(() => setLockHint(null), 4000);
    return () => window.clearTimeout(t);
  }, [lockHint]);
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 8000);
    return () => window.clearTimeout(t);
  }, [undo]);
  useEffect(() => {
    if (!savedFlash) return;
    const t = window.setTimeout(() => setSavedFlash(0), 2500);
    return () => window.clearTimeout(t);
  }, [savedFlash]);
  const locked = (tool: string) => {
    sfx("soft-fail");
    void say(SAY.studioLocked);
    const where = unlockedWhere(`tool:${tool}`);
    const text = where ? `${powerName(`tool:${tool}`)}: opens on Music island ${where.n}, ${where.title}` : "Keep learning in Music to open this.";
    setLockHint((h) => ({ tool, text, k: (h?.k ?? 0) + 1 }));
  };
  const go = (t: Tab) => {
    sfx("pick");
    setTab(t);
    setBoard(null);
    setLockHint(null);
    const line = t === "beat" ? SAY.studioBeat : t === "tune" ? SAY.studioTune : t === "chords" ? SAY.studioChords : null;
    if (little && line && !spoken.current.has(t)) {
      spoken.current.add(t);
      void say(line);
    }
  };

  const steps = song.bars * STEPS_PER_BAR;
  // One bar at a time (8 eighth-note steps), so the beats always group the way kids learn them.
  const pageBars = 1;
  const pages = Math.ceil(song.bars / pageBars);
  const pageNow = Math.min(page, pages - 1);
  const off = pageNow * pageBars * STEPS_PER_BAR;
  const span = pageBars * STEPS_PER_BAR;
  const beat = player.beat;
  const playStep = player.playing && !whole && beat !== null && beat >= 0 ? Math.floor(beat * 2) % steps : -1;
  const partNow = player.playing && whole && beat !== null ? (sectionAtBeat(song, beat)?.i ?? -1) : -1;
  const pagePlay = playStep >= off && playStep < off + span ? playStep - off : -1;
  const mpitches = melodyPitches(song, powers);
  const mode = songMode(song.scale);
  const palette = mode === "minor" ? MINOR_PALETTE : MAJOR_PALETTE;
  const grooves = powers.grooves.flatMap((g) => {
    const gr = grooveRows(g, powers);
    return gr ? [{ g, gr }] : [];
  });

  // The scales to pick from: they share the row above the note grid with its Hold switch.
  const scaleRow = powers.scales.some((x) => x !== "sml") ? (
    <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
      <span className="l-kicker ml-2 mr-1">Notes</span>
      {(["sml", ...powers.scales.filter((x) => x !== "sml" && x !== "somi")] as ScaleKind[]).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={song.scale === k}
          onClick={() => {
            if (song.scale === k) return;
            sfx("pick");
            // The notes that are in the new scale stay; the rest (and holds left hanging) go.
            replace("notes", (s) => {
              const fits = melodyPitches({ ...s, scale: k }, powers);
              let kept = false;
              const notes = s.melody.notes.map((n) => {
                if (typeof n === "number") {
                  kept = fits.includes(s.key + n);
                  return kept ? n : null;
                }
                if (n === "-") return kept ? n : null;
                kept = false;
                return null;
              });
              return { ...s, scale: k, melody: { ...s.melody, notes } };
            });
          }}
          className="l-opt"
        >
          {k === "sml" ? "My notes" : SCALE_NAMES[k] ?? k}
        </button>
      ))}
    </div>
  ) : null;
  const longShelf = powers.insts.length > 6;
  const instButton = (id: InstId, which: "tune" | "chords") => (
    <button type="button" aria-haspopup="dialog" onClick={() => (sfx("tap"), setBoard(which))} className="l-opt l-opt--pic" aria-label={`Instrument: ${INSTRUMENTS[id].name}. Change it`}>
      <InstrumentPic id={id} size={32} /> {INSTRUMENTS[id].name} <ChevronDown className="h-4 w-4 opacity-60" strokeWidth={2.8} aria-hidden />
    </button>
  );
  const keyButton = has("keys") ? (
    <button type="button" aria-haspopup="dialog" onClick={() => (sfx("tap"), setBoard("key"))} className="l-opt" aria-label={`Key: ${noteName(song.key, { flats: true })}. Change it`}>
      Key {noteName(song.key, { flats: true })} <ChevronDown className="h-4 w-4 opacity-60" strokeWidth={2.8} aria-hidden />
    </button>
  ) : null;
  const tuneTools = longShelf || keyButton || scaleRow ? (
    <>
      {longShelf && instButton(song.melody.inst, "tune")}
      {keyButton}
      {scaleRow}
    </>
  ) : null;
  const tuneHead = tuneTools || has("holds") ? 56 : 0;
  // An instrument that's picked says hello with a note from this song.
  const setTuneInst = (id: InstId) => {
    playNote(id, mpitches[Math.floor(mpitches.length / 2)] ?? song.key, 0.9, 0.85);
    update((s) => ({ ...s, melody: { ...s.melody, inst: id } }));
  };
  const setChordInst = (id: InstId) => {
    playChord(mode === "minor" ? "i" : "I", song.key, mode, id);
    update((s) => ({ ...s, chords: { ...s.chords, inst: id } }));
  };
  const chordInsts = CHORD_INSTS.filter((i) => powers.insts.includes(i) || i === "piano");
  const grooveChips = (
    <>
      <span className="l-kicker mr-1">Grooves</span>
      {grooves.map(({ g, gr }) => (
        <button key={g} type="button" onClick={() => (sfx("pick"), replace("groove", (s) => ({ ...s, swing: has("swing") ? (GROOVES[g].swing ?? 0) : 0, beat: { rows: gr.rows, grid: gr.grid.map((x) => x.repeat(s.bars)) } })))} className="l-opt">
          {grooveName(g)}
        </button>
      ))}
    </>
  );
  // The shortest a row of notes may be (a row is as wide as the board, so it's still easy to hit).
  const least = mpitches.length >= 10 ? (short ? 28 : 33) : short ? 37 : 40;

  const tabs: { id: Tab; label: string; icon: ReactNode; lock?: string }[] = [
    { id: "beat", label: "Beat", icon: <InstrumentPic id="drumkit" size={40} /> },
    { id: "tune", label: "Tune", icon: <InstrumentPic id="bells" size={40} /> },
    { id: "chords", label: "Chords", icon: <InstrumentPic id="piano" size={40} />, lock: has("chords") ? undefined : "chords" },
    { id: "words", label: "Words", icon: <Glyph e="🎤" size={36} />, lock: has("lyrics") ? undefined : "lyrics" },
    { id: "song", label: "Song", icon: <InstrumentPic id="mixer" size={40} />, lock: has("sections") ? undefined : "sections" },
    { id: "songs", label: `My Songs${kid.songs.length ? ` (${kid.songs.length})` : ""}`, icon: <InstrumentPic id="vinyl" size={40} /> },
  ];

  if (concert) return <Concert song={song} look={look} audience={audience} reduced={reduced} onClose={() => setConcert(false)} />;

  return (
    <div className="l-page l-page--fit">
      {/* Top: back · the song's name · keep it · concert */}
      <div className="l-head relative flex-wrap">
        <button type="button" aria-label="Back" onClick={() => (sfx("tap"), player.stop(), dirty && keep(), onBack())} className="l-pill" data-round>
          <ArrowLeft className="h-6 w-6" strokeWidth={2.6} />
        </button>
        <button type="button" onClick={() => (sfx("tap"), void say(SAY.studioName), setNaming(true))} className="l-pill min-w-0 !justify-start !pl-2" aria-label={`Song name: ${song.title}. Change it`}>
          <Glyph e={coverPic(song.title)} size={40} />
          <span className="truncate text-[22px] font-extrabold" aria-hidden>{song.title}</span>
          <Pencil className="h-[18px] w-[18px] shrink-0 text-[var(--l-ink-2)]" aria-hidden />
        </button>
        <div className="ml-auto flex items-center gap-2.5">
          <Chunk tone={dirty && !empty ? "green" : "glass"} onClick={() => (empty ? nothingYet() : (sfx("pick"), keep(), setSavedFlash((n) => n + 1), void say(SAY.songSaved)))} className={cn("flex h-14 items-center gap-2 rounded-full px-5 font-display text-[18px] font-bold", empty && "!text-[var(--l-ink-2)]")}>
            <Save className="h-5 w-5" /> {dirty || empty ? "Keep it" : "Kept"}
          </Chunk>
          <Chunk tone={empty ? "glass" : "violet"} onClick={() => (empty ? nothingYet() : (sfx("pick"), player.stop(), dirty && keep(), setConcert(true)))} className={cn("flex h-14 items-center gap-2 rounded-full px-5 font-display text-[18px] font-bold", empty && "!text-[var(--l-ink-2)]")}>
            <Glyph e="🎤" size={28} className={empty ? "opacity-60" : undefined} /> Concert
          </Chunk>
        </div>
        {savedFlash > 0 && !dirty && (
          <span key={savedFlash} role="status" className="l-pop-in absolute right-0 top-full z-[6] rounded-full bg-[var(--l-green)] px-4 py-2 font-display text-[16px] font-bold text-[#04301f]">
            Saved in My Songs
          </span>
        )}
      </div>
      <SoundOffNote />

      {/* Tabs (a locked one says where it opens, in a note that points at it) */}
      <div className="l-tabs relative" role="tablist" aria-label="Studio">
        {tabs.map((t) => (
          <span key={t.id} role="presentation" className="relative">
            <button
              type="button"
              onClick={() => (t.lock ? locked(t.lock) : go(t.id))}
              aria-label={t.lock ? `${t.label} (locked)` : undefined}
              role="tab"
              aria-selected={tab === t.id}
              className={cn("l-chunk l-tab", tab === t.id && "l-paper", t.lock && "opacity-55")}
            >
              {t.icon}
              {t.label}
              {t.lock && <Lock className="h-5 w-5" />}
            </button>
            {t.lock && lockHint?.tool === t.lock && <LockNote key={lockHint.k} text={lockHint.text} />}
          </span>
        ))}
        {/* Undo stands at the end of this row, over nothing: it never moves what a child taps next. */}
        {undo && (
          <Chunk
            key={undo.k}
            tone="blue"
            onClick={() => {
              sfx("whoosh");
              const back = undo.song;
              setUndo(null);
              update(() => back);
            }}
            className="l-pop-in absolute right-0 top-1 flex h-12 items-center gap-2 rounded-full px-5 font-display text-[17px] font-bold"
          >
            <RotateCcw className="h-5 w-5" strokeWidth={2.6} /> Undo<span className="hidden min-[1160px]:inline">{undo.what}</span>
          </Chunk>
        )}
      </div>

      {/* The workbench */}
      <div className="l-paper l-bench">
        {tab === "beat" && (
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {song.beat.rows.map((r, i) => (
                <span key={r} className="flex h-11 items-center rounded-full bg-[var(--l-card-2)]">
                  <button type="button" onPointerDown={() => playDrum(r)} aria-label={`Hear ${DRUMS[r].name}`} className={cn("flex h-11 items-center gap-1.5 rounded-full pl-1.5 font-display text-base font-bold text-[var(--l-ink)]", song.beat.rows.length > 1 ? "pr-1" : "pr-4")}>
                    <InstrumentPic id={r} size={34} /> {DRUMS[r].name}
                  </button>
                  {song.beat.rows.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${DRUMS[r].name}`}
                      onClick={() => {
                        sfx("tap");
                        const take = (s: StudioSong) => ({ ...s, beat: { rows: s.beat.rows.filter((_, k) => k !== i), grid: s.beat.grid.filter((_, k) => k !== i) } });
                        if (song.beat.grid[i]?.includes("x")) replace("drum", take);
                        else update(take);
                      }}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--l-ink-2)] active:bg-black/5"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  )}
                </span>
              ))}
              {song.beat.rows.length < 6 && powers.drums.some((d) => !song.beat.rows.includes(d)) && (
                <Chunk tone="blue" onClick={() => (sfx("tap"), setBoard("drum"))} aria-haspopup="dialog" className="flex h-11 items-center gap-1.5 rounded-full px-4 font-display text-base font-bold">
                  <Plus className="h-5 w-5" strokeWidth={2.6} /> Add a drum
                </Chunk>
              )}
              {grooves.length > 0 && grooves.length <= 3 && <div className="ml-auto flex items-center gap-2">{grooveChips}</div>}
            </div>
            {grooves.length > 3 && <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">{grooveChips}</div>}
            <Fill min={beatBoardMin(song.beat.rows.length, short)}>
              {(h) => (
                <BeatGrid
                  rows={song.beat.rows}
                  steps={span}
                  grid={song.beat.grid.map((g) => g.slice(off, off + span))}
                  playStep={pagePlay}
                  size={little && !short ? "lg" : "md"}
                  fillH={h}
                  compact={short}
                  onChange={(part) => update((s) => ({ ...s, beat: { ...s.beat, grid: s.beat.grid.map((g, i) => g.slice(0, off) + (part[i] ?? g.slice(off, off + span)) + g.slice(off + span)) } }))}
                />
              )}
            </Fill>
          </div>
        )}
        {tab === "tune" && (
          <div className="flex flex-1 flex-col gap-3">
            {!longShelf && (
              <div className="flex flex-wrap items-center gap-2">
                {powers.insts.map((id) => (
                  <button key={id} type="button" aria-pressed={song.melody.inst === id} onClick={() => setTuneInst(id)} className="l-opt l-opt--pic">
                    <InstrumentPic id={id} size={32} /> {INSTRUMENTS[id].name}
                  </button>
                ))}
              </div>
            )}
            <Fill min={tuneHead + mpitches.length * least}>
              {(h) => (
                <MelodyGrid
                  head={tuneTools}
                  rowH={Math.max(least, Math.min(96, Math.floor((h - tuneHead) / Math.max(1, mpitches.length))))}
                  pitches={mpitches}
                  tonic={song.key}
                  labels={bandOf(grade) === "little" ? "colors" : little ? "solfege" : "letters"}
                  inst={song.melody.inst}
                  holds={has("holds")}
                  bar={SLOTS_PER_BAR}
                  size={bandOf(grade) === "little" && !short ? "lg" : "md"}
                  playSlot={pagePlay}
                  fits={song.chords.on ? (slot) => chordTonesAt(song, slot + off) : undefined}
                  notes={song.melody.notes.slice(off, off + span).map((n) => (typeof n === "number" ? song.key + n : n))}
                  onChange={(part) => update((s) => ({ ...s, melody: { ...s.melody, notes: [...s.melody.notes.slice(0, off), ...part.map((n) => (typeof n === "number" ? n - s.key : n)), ...s.melody.notes.slice(off + span)] } }))}
                />
              )}
            </Fill>
          </div>
        )}
        {tab === "chords" && (
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {STYLES.map((st) => (
                <button key={st.id} type="button" aria-pressed={song.chords.style === st.id} onClick={() => (sfx("pick"), update((s) => ({ ...s, chords: { ...s.chords, style: st.id } })))} className="l-opt">
                  {st.label}
                </button>
              ))}
              <span className="mx-1 h-6 w-px bg-[var(--l-line)]" />
              {instButton(song.chords.inst, "chords")}
              {keyButton}
              {has("bass") && (
                <button type="button" onClick={() => (sfx("pick"), update((s) => ({ ...s, bass: { ...s.bass, on: !s.bass.on, inst: powers.insts.includes("synthbass") && s.bass.inst === "bass" && s.bass.on ? "synthbass" : s.bass.inst } })))} aria-pressed={song.bass.on} className="l-opt l-opt--pic ml-auto">
                  <InstrumentPic id={song.bass.inst} size={30} /> Bass {song.bass.on ? "on" : "off"}
                </button>
              )}
            </div>
            <div className="flex flex-1 items-center">
            <ChordStrip
              palette={palette}
              tonic={song.key}
              scale={mode}
              size={short ? "md" : "lg"}
              compact={short}
              inst={song.chords.inst}
              playBar={playStep >= 0 ? Math.floor(playStep / STEPS_PER_BAR) : -1}
              value={song.chords.on ? song.chords.romans.map((r) => (r === "-" ? null : r)) : song.chords.romans.map(() => null)}
              onChange={(v) => update((s) => ({ ...s, chords: { ...s.chords, on: v.some(Boolean), romans: v.map((x) => x ?? "-") } }))}
            />
            </div>
          </div>
        )}
        {tab === "words" && (
          <div className="flex flex-1 flex-col gap-2.5">
            <p className="px-1 font-display text-[17px] font-semibold text-[var(--l-ink-2)]">One line for each bar. They roll by in your concert.</p>
            {Array.from({ length: Math.max(1, song.bars) }, (_, i) => (
              <label key={i} className="l-lyricline" data-on={playStep >= 0 && Math.floor(playStep / STEPS_PER_BAR) === i ? true : undefined}>
                <span className="l-lyricline__n" aria-hidden>{i + 1}</span>
                <input
                  aria-label={`Words for bar ${i + 1}`}
                  value={song.lyrics[i] ?? ""}
                  maxLength={60}
                  placeholder={["Sailing on the moonlight sea", "My dolphin friend is here with me", "Waves go up and waves go down", "We sing the song all over town"][i % 4]}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSong((s) => {
                      const lyrics = Array.from({ length: Math.max(s.lyrics.length, i + 1) }, (_, k) => (k === i ? v : (s.lyrics[k] ?? "")));
                      return { ...s, lyrics: lyrics.slice(0, 8) };
                    });
                    setDirty(true);
                  }}
                />
              </label>
            ))}
            {song.bars < 4 && has("bars4") && <p className="px-1 pt-1 text-[16px] font-medium text-[var(--l-ink-2)]">For more lines, make the loop longer: choose more bars below.</p>}
          </div>
        )}
        {tab === "song" && (
          <div className="flex flex-1 flex-col gap-3">
            <p className="px-1 font-display text-[17px] font-semibold text-[var(--l-ink-2)]">Build your song: add sections in order. Each one plays your loop with different parts.</p>
            <div className="flex flex-wrap items-center gap-2.5">
              {SECTION_IDS.map((id: SectionId) => (
                <button key={id} type="button" disabled={song.sections.length >= 10} onClick={() => (sfx("pick"), update((s) => ({ ...s, sections: [...s.sections, id] })))} className="l-chunk flex h-14 items-center gap-1.5 rounded-full pl-4 pr-5 font-display text-[18px] font-bold disabled:opacity-60" style={{ "--f": SECTION_PARTS[id].color, color: onColor(SECTION_PARTS[id].color) } as CSSProperties}>
                  <Plus className="h-5 w-5" strokeWidth={2.6} /> {SECTION_PARTS[id].name}
                </button>
              ))}
              {song.sections.length > 0 && (
                <Chunk tone="violet" onClick={() => (sfx("pick"), whole && player.playing ? (player.stop(), setWhole(false)) : playWhole(song))} className="ml-auto flex h-14 items-center gap-2 rounded-full px-6 font-display text-[18px] font-bold">
                  {whole && player.playing ? <Square className="h-4 w-4" fill="currentColor" strokeWidth={0} /> : <Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />}
                  {whole && player.playing ? "Stop" : "Play the whole song"}
                </Chunk>
              )}
            </div>
            <div className="flex min-h-[110px] flex-1 flex-wrap content-center items-center justify-center gap-3 rounded-[24px] bg-[var(--l-card-2)] p-4">
              {song.sections.length === 0 && (
                <div className="flex w-full flex-col items-center gap-3 text-center">
                  <InstrumentPic id="mixer" size={short ? 64 : 84} />
                  <p className="text-balance font-display text-[19px] font-bold leading-snug text-[var(--l-ink)]">Your loop plays twice until you add sections.</p>
                  <Chunk tone="violet" onClick={() => (sfx("pick"), update((s) => ({ ...s, sections: [...CLASSIC] })))} className="h-12 rounded-full px-6 font-display text-[18px] font-bold">
                    Start with a classic order
                  </Chunk>
                </div>
              )}
              {song.sections.map((id, i) => {
                const pp = SECTION_PARTS[id];
                const parts = [pp.beat && "beat", pp.bass && "bass", pp.chords && "chords", pp.melody && "tune"].filter(Boolean).join(", ");
                return (
                  <button key={i} type="button" data-on={partNow === i || undefined} onClick={() => (sfx("tap"), replace("section", (s) => ({ ...s, sections: s.sections.filter((_, k) => k !== i) })))} className="l-chunk l-songpart" style={{ "--f": pp.color, color: onColor(pp.color) } as CSSProperties} aria-label={`${i + 1}. ${pp.name}: ${parts}. Take it out`}>
                    <span className="l-songpart__name">
                      {pp.name}
                      <X className="h-4 w-4 opacity-55" strokeWidth={3} aria-hidden />
                    </span>
                    <span className="l-songpart__parts" aria-hidden>
                      {pp.beat && <InstrumentPic id="drumkit" size={30} />}
                      {pp.bass && <InstrumentPic id={song.bass.inst} size={30} />}
                      {pp.chords && <InstrumentPic id={song.chords.inst} size={30} />}
                      {pp.melody && <InstrumentPic id={song.melody.inst} size={30} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {tab === "songs" && (
          <MySongs
            songs={kid.songs}
            current={song.id}
            onOpen={(s) => {
              player.stop();
              setPage(0);
              setTab("beat");
              if (s.id === song.id) return; // already open: keep the edits
              if (dirty) keep();
              setSong(s);
              setDirty(false);
            }}
            onNew={() => {
              player.stop();
              if (dirty) keep();
              setSong(starter(powers));
              setDirty(false);
              setPage(0);
              setTab("beat");
            }}
            onDelete={(id) => {
              onDelete(id);
              if (id === song.id) {
                setSong(starter(powers));
                setDirty(false);
                setPage(0);
              }
            }}
          />
        )}
        {board === "drum" && (
          <PickBoard title="Add a drum" onClose={() => setBoard(null)}>
            {powers.drums
              .filter((d) => !song.beat.rows.includes(d))
              .map((d) => (
                <PickTile key={d} id={d} name={DRUMS[d].name} onPick={() => (playDrum(d), setBoard(null), update((s) => ({ ...s, beat: { rows: [...s.beat.rows, d], grid: [...s.beat.grid, ".".repeat(s.bars * STEPS_PER_BAR)] } })))} />
              ))}
          </PickBoard>
        )}
        {(board === "tune" || board === "chords") && (
          <PickBoard title={board === "tune" ? "Who plays the tune" : "Who plays the chords"} done onClose={() => setBoard(null)}>
            {(board === "tune" ? powers.insts : chordInsts).map((id) => (
              <PickTile key={id} id={id} name={INSTRUMENTS[id].name} on={(board === "tune" ? song.melody.inst : song.chords.inst) === id} onPick={() => (board === "tune" ? setTuneInst(id) : setChordInst(id))} />
            ))}
          </PickBoard>
        )}
        {board === "key" && (
          <PickBoard title="The key: the note your song comes home to" done onClose={() => setBoard(null)}>
            {KEYS.map((k) => (
              <button key={k} type="button" aria-pressed={song.key === k} aria-label={`Key of ${noteName(k, { flats: true })}`} onClick={() => (playNote(song.melody.inst, k, 0.9, 0.85), update((s) => ({ ...s, key: k })))} className="l-picktile">
                <span className="flex h-[66px] w-[66px] items-center justify-center rounded-full font-display text-[28px] font-bold" style={{ background: noteColor(k), color: onColor(noteColor(k)) }}>
                  {noteName(k, { flats: true })}
                </span>
              </button>
            ))}
          </PickBoard>
        )}
      </div>

      {/* Transport: play · tempo · swing · loop length · key · pages */}
      {tab !== "songs" && (
        <div className="l-transport">
          <PlayButton size={short ? 64 : 76} playing={player.playing} onClick={toggle} pulse />
          {has("tempo") ? (
            <div className="l-seg">
              <Chunk tone="glass" aria-label="Slower" onClick={() => update((s) => ({ ...s, bpm: Math.max(60, s.bpm - 6) }))} className="flex h-12 w-12 items-center justify-center rounded-full" style={{ borderRadius: 999 }}>
                <Minus className="h-5 w-5" />
              </Chunk>
              <span className="min-w-[120px] text-center font-display text-lg font-extrabold text-[var(--l-ink)]">
                {song.bpm} bpm <span className="block text-[14px] font-semibold text-[var(--l-ink-2)]">{tempoWord(song.bpm)}</span>
              </span>
              <Chunk tone="glass" aria-label="Faster" onClick={() => update((s) => ({ ...s, bpm: Math.min(180, s.bpm + 6) }))} className="flex h-12 w-12 items-center justify-center rounded-full" style={{ borderRadius: 999 }}>
                <Plus className="h-5 w-5" />
              </Chunk>
            </div>
          ) : (
            <span className="relative">
              <button type="button" onClick={() => locked("tempo")} className="l-opt l-opt--solo">
                <Lock className="h-4 w-4" /> Speed dial
              </button>
              {lockHint?.tool === "tempo" && <LockNote key={lockHint.k} up text={lockHint.text} />}
            </span>
          )}
          {has("swing") && (
            <button type="button" onClick={() => (sfx("pick"), update((s) => ({ ...s, swing: s.swing ? 0 : 0.28 })))} aria-pressed={!!song.swing} className="l-opt l-opt--solo">
              Swing {song.swing ? "on" : "off"}
            </button>
          )}
          {(has("bars2") || has("bars4")) && (
            <div className="l-seg" role="group" aria-label="Bars in the loop">
              <span className="l-kicker pl-3.5 pr-1" aria-hidden>Bars</span>
              {([1, 2, 4] as const)
                .filter((b) => b === 1 || (b === 2 && (has("bars2") || has("bars4"))) || (b === 4 && has("bars4")))
                .map((b) => (
                  <button
                    key={b}
                    type="button"
                    aria-label={`${b} bar${b > 1 ? "s" : ""}`}
                    aria-pressed={song.bars === b}
                    onClick={() => {
                      if (song.bars === b) return;
                      sfx("pick");
                      setPage(0);
                      // A shorter loop drops the bars past its end: that can be undone.
                      if (b < song.bars) replace("loop", (s) => resize(s, b));
                      else update((s) => resize(s, b));
                    }}
                    className="l-opt !min-w-11 !px-2"
                  >
                    {b}
                  </button>
                ))}
            </div>
          )}
          {/* Which bar of the loop is on the grid (only the beat and the tune have one). */}
          {pages > 1 && (tab === "beat" || tab === "tune") && (
            <div className="l-seg ml-auto">
              {Array.from({ length: pages }, (_, k) => (
                <button key={k} type="button" aria-pressed={pageNow === k} onClick={() => (sfx("tap"), setPage(k))} className="l-opt">
                  Bar {k + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {naming && (
        <NamePicker
          title={song.title}
          onClose={() => setNaming(false)}
          onPick={(t) => {
            setNaming(false);
            update((s) => ({ ...s, title: t }));
          }}
        />
      )}
    </div>
  );
}
