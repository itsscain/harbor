"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { inkOn } from "@/lib/kiosk/colors";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { SAY } from "@/lib/learn/script";
import type { BoatLook } from "@/lib/learn/meta";
import type { DrumId, InstId } from "@/lib/learn/mus/types";
import { SECTION_PARTS, sectionAtBeat, songPlan, songScoreOf, type StudioSong } from "@/lib/learn/mus/song";
import { Chunk } from "../../kit";
import { SideBoat } from "../../KidBoat";
import { Pet } from "../../boat/Pet";
import type { Trick } from "../../boat/pets/rig";
import { CreatureView } from "../../tank/CreatureView";
import { Confetti } from "../../../Confetti";
import { Glyph } from "../../art/Glyph";
import { InstrumentPic } from "../kit/kit";
import { usePlayer } from "../kit/player";
import { coverPic } from "./NamePicker";

// The concert: the child's own song, performed on the water at night. Their boat is the stage, their
// pet dances a new trick every bar, the band plays from its own raft (each instrument only while its
// part is really sounding), the aquarium friends they've hatched bob along in the water in front, the
// lights swell softly with the beat, and the words roll by. At the end, a bravo.

/** Sea friends who come to every show (until the child hatches their own). */
const DEFAULT_AUDIENCE = ["sunny", "splash", "bubbles", "pinch", "shelly"].map((id) => ({ id, scale: 1 }));
const STARS: CSSProperties[] = Array.from({ length: 30 }, (_, k) => ({ left: `${(k * 37) % 100}%`, top: `${(k * 23) % 52}%`, width: 2 + (k % 3), height: 2 + (k % 3), animationDelay: `${(k % 7) * 0.5}s` }));
const BEAMS = [
  { x: "22%", color: "#ff7ab8", sway: "9s" },
  { x: "50%", color: "#ffd98a", sway: "11s" },
  { x: "78%", color: "#6fe3cf", sway: "8s" },
];
/** Bulbs along the string of lanterns (the same curve as its path, as percentages). */
const LANTERNS = Array.from({ length: 13 }, (_, k) => {
  const x = (k + 0.5) / 13;
  const seg = Math.min(2, Math.floor(x * 3));
  const t = x * 3 - seg;
  const [y0, c, y1] = [[8, 96, 30], [30, -36, 30], [30, 96, 8]][seg];
  return { x: `${(x * 100).toFixed(2)}%`, y: `${((1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * c + t * t * y1).toFixed(1)}px` };
});
const TRICKS: Trick[] = ["dance", "bounce", "spin", "jump", "flap", "wave", "shake", "flip"];

export function Concert({ song, look, audience, reduced, onClose }: { song: StudioSong; look: BoatLook; audience: { id: string; scale: number }[]; reduced: boolean; onClose: () => void }) {
  const player = usePlayer();
  const score = useMemo(() => songScoreOf(song), [song]);
  const [done, setDone] = useState(false);
  const [run, setRun] = useState(0);
  const spb = 60 / song.bpm;
  useEffect(() => {
    // Left during the hello line? Then the song never starts (the voice still finishes its promise).
    let live = true;
    const t = window.setTimeout(() => {
      void say(SAY.studioCrowd).then(() => {
        if (!live) return;
        player.play(score, {
          onEnd: () => {
            setDone(true);
            sfx("legendary");
          },
        });
      });
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
    // Starts once per encore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);
  const beat = player.beat ?? -1;
  const bar = beat >= 0 ? Math.floor(beat / 4) : -1;
  const pulse = beat >= 0 ? Math.floor(beat) : -1;
  // Which section is playing (for its name, the lyric line, and who's playing on the band's raft).
  const sectionAt = beat >= 0 ? sectionAtBeat(song, beat) : null;
  const parts = sectionAt ? SECTION_PARTS[sectionAt.id] : { beat: true, bass: true, chords: true, melody: true };
  const band: { id: InstId | DrumId | "drumkit"; on: boolean }[] = [
    ...(song.beat.grid.some((g) => g.includes("x")) ? [{ id: "drumkit" as const, on: parts.beat }] : []),
    ...(song.bass.on ? [{ id: song.bass.inst, on: parts.bass }] : []),
    ...(song.chords.on && song.chords.romans.some((r) => r !== "-") ? [{ id: song.chords.inst, on: parts.chords }] : []),
    ...(song.melody.notes.some((n) => typeof n === "number") ? [{ id: song.melody.inst, on: parts.melody }] : []),
  ];
  const plan = songPlan(song);
  const bars = plan.reduce((n, x) => n + x.bars, 0);
  const lyric = song.lyrics.length && bar >= 0 ? song.lyrics[(sectionAt ? sectionAt.barIn : bar) % song.lyrics.length] : "";
  const trick: Trick = TRICKS[Math.max(0, bar) % TRICKS.length];
  const live = player.playing && !reduced;
  const groove = (k = 1) => ({ "--beat": `${spb * k}s` }) as CSSProperties;
  return (
    <div className="l-concert" data-live={player.playing || undefined}>
      {/* The sky: stars, a string of lanterns, and three lights that sway and swell with the beat. */}
      <div className="l-concert__sky" aria-hidden>
        {STARS.map((st, k) => (
          <i key={k} className="l-twinkle" style={st} />
        ))}
        {BEAMS.map((b, k) => (
          <span key={k} className="l-concert__beam" style={{ left: b.x, "--beam": b.color, animationDuration: b.sway, opacity: pulse >= 0 && pulse % BEAMS.length === k ? 0.72 : 0.42 } as CSSProperties} />
        ))}
        <svg className="l-concert__lanterns" viewBox="0 0 1200 120" preserveAspectRatio="none">
          <path d="M0 8 Q 200 96 400 30 T 800 30 T 1200 8" fill="none" stroke="rgba(214,228,245,0.28)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {LANTERNS.map((l, k) => (
          <i key={k} className="l-concert__bulb" style={{ left: l.x, top: l.y }} />
        ))}
      </div>
      <div className="l-concert__sea" aria-hidden>
        {BEAMS.map((b, k) => (
          <span key={k} className="l-concert__pool" style={{ left: b.x, "--beam": b.color } as CSSProperties} />
        ))}
        <span className="l-concert__swell" />
        <span className="l-concert__swell" data-two />
      </div>

      {/* The stage: the child's boat, their pet dancing, and the band on its own raft. */}
      <div className={cn("l-concert__boat", live && "m-groove")} style={groove(2)}>
        <SideBoat look={{ ...look, pet: null }} size={340} bob={!reduced} still={reduced} night />
      </div>
      {look.pet && (
        <div className="l-concert__raft" data-side="left">
          <Pet id={look.pet} size={150} trick={bar >= 0 && !reduced ? { t: trick, k: bar } : null} />
          <Raft />
        </div>
      )}
      {band.length > 0 && (
        <div className="l-concert__raft" data-side="right">
          <div className="flex items-end justify-center gap-1 px-4">
            {band.map((m, k) => (
              <span key={k} className={cn("l-concert__player", live && m.on && "m-groove")} data-rest={!m.on || undefined} style={{ ...groove(k % 2 ? 2 : 1), animationDelay: `${k * 0.06}s` }}>
                <InstrumentPic id={m.id} size={86} />
              </span>
            ))}
          </div>
          <Raft />
        </div>
      )}

      {/* The audience, in the water in front */}
      <div className="l-concert__crowd" aria-hidden>
        {(audience.length ? audience : DEFAULT_AUDIENCE).map((c, k) => (
          <span key={k} className={cn(live && "m-groove")} style={{ ...groove(k % 2 ? 2 : 1), animationDelay: `${k * 0.07}s` }}>
            <CreatureView id={c.id} size={Math.round(88 * Math.min(1.35, c.scale))} animate={!reduced} />
          </span>
        ))}
      </div>
      <span className="l-concert__front" aria-hidden />

      {/* The song's name, how far along it is, and the words */}
      <div className="l-concert__top">
        <span className="l-concert__title">
          <Glyph e={coverPic(song.title)} size={40} />
          {song.title}
          {sectionAt && <span className="l-concert__section" style={{ background: SECTION_PARTS[sectionAt.id].color, color: inkOn(SECTION_PARTS[sectionAt.id].color) }}>{SECTION_PARTS[sectionAt.id].name}</span>}
        </span>
        <span className="l-concert__bar" role="img" aria-label={`Bar ${Math.max(1, bar + 1)} of ${bars}`}>
          {plan.map((x, k) => {
            const before = plan.slice(0, k).reduce((n, y) => n + y.bars, 0);
            const full = done ? 1 : Math.min(1, Math.max(0, (bar + 1 - before) / x.bars));
            return (
              <i key={k} style={{ flexGrow: x.bars, "--f": x.id ? SECTION_PARTS[x.id].color : "#e85fa6" } as CSSProperties}>
                <b style={{ width: `${full * 100}%` }} />
              </i>
            );
          })}
        </span>
        {lyric && (
          <span key={`${bar}:${lyric}`} className="l-concert__words l-pop-in">
            {lyric}
          </span>
        )}
      </div>
      <button type="button" aria-label="Leave the concert" onClick={() => (sfx("tap"), player.stop(), onClose())} className="l-pill l-pill--over absolute right-5 top-4" data-round>
        <X className="h-6 w-6" strokeWidth={2.6} />
      </button>
      {done && (
        <div className="l-concert__bravo">
          {!reduced && <Confetti count={60} spread={520} accent="#ff6fb5" />}
          <p className="l-pop-in font-display text-[76px] font-extrabold leading-none tracking-[-0.03em] text-[var(--l-ink)]">Bravo</p>
          <div className="relative flex flex-wrap justify-center gap-3">
            <Chunk tone="green" onClick={() => (sfx("pick"), setDone(false), setRun((r) => r + 1))} className="flex h-16 items-center gap-2.5 rounded-full px-8 font-display text-[21px] font-bold">
              <RotateCcw className="h-6 w-6" strokeWidth={2.6} /> Play it again
            </Chunk>
            <Chunk tone="glass" onClick={() => (sfx("tap"), onClose())} className="h-16 rounded-full px-8 font-display text-[19px] font-bold">
              Back to the Studio
            </Chunk>
          </div>
        </div>
      )}
    </div>
  );
}

/** A wooden raft for someone to stand on. */
function Raft() {
  return (
    <span className="l-concert__deck" aria-hidden>
      <i />
      <i />
    </span>
  );
}
